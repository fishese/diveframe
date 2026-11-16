#include <android/log.h>
#include <jni.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>

#include <libdivecomputer/ble.h>
#include <libdivecomputer/context.h>
#include <libdivecomputer/custom.h>
#include <libdivecomputer/datetime.h>
#include <libdivecomputer/descriptor.h>
#include <libdivecomputer/device.h>
#include <libdivecomputer/parser.h>
#include <libdivecomputer/version.h>

#define PROFILE_CAPTURE_MAX 2048
#define PROFILE_OUTPUT_MAX PROFILE_CAPTURE_MAX
#define PROFILE_TANK_MAX 8

typedef struct {
    JNIEnv *env;
    jobject collector;
    jmethodID on_devinfo;
    jmethodID on_dive;
    jmethodID on_progress;
    unsigned int dive_limit;
    unsigned int dive_count;
    int cancelled;
    dc_context_t *context;
    dc_descriptor_t *descriptor;
    dc_device_t *device;
    jclass parsed_class;
} download_state_t;

typedef struct {
    JNIEnv *env;
    jclass native_class;
} ble_bridge_t;

static JavaVM *g_jvm = NULL;

static const char *status_message(dc_status_t status);

static jobject
parse_dive(
    JNIEnv *env,
    dc_context_t *context,
    dc_descriptor_t *descriptor,
    dc_device_t *device,
    const unsigned char *data,
    size_t size,
    jclass parsed_class);

#define LOG_TAG "DiveFrameDC"
#define LOG_TAIL_LINES 24
#define LOG_TAIL_LINE_LEN 160

static char g_log_tail[LOG_TAIL_LINES][LOG_TAIL_LINE_LEN];
static unsigned int g_log_count = 0;

static void
log_tail_reset(void)
{
    g_log_count = 0;
    memset(g_log_tail, 0, sizeof(g_log_tail));
}

static void
log_tail_append(const char *line)
{
    unsigned int slot = g_log_count % LOG_TAIL_LINES;
    strncpy(g_log_tail[slot], line, LOG_TAIL_LINE_LEN - 1);
    g_log_tail[slot][LOG_TAIL_LINE_LEN - 1] = '\0';
    g_log_count++;
}

static void
log_tail_join(char *buffer, size_t size)
{
    if (size == 0) {
        return;
    }
    buffer[0] = '\0';

    unsigned int total = g_log_count < LOG_TAIL_LINES ? g_log_count : LOG_TAIL_LINES;
    unsigned int start = g_log_count < LOG_TAIL_LINES ? 0 : g_log_count % LOG_TAIL_LINES;
    for (unsigned int i = 0; i < total; ++i) {
        unsigned int slot = (start + i) % LOG_TAIL_LINES;
        strncat(buffer, g_log_tail[slot], size - strlen(buffer) - 1);
        strncat(buffer, "\n", size - strlen(buffer) - 1);
    }
}

static void
dc_log_cb(
    dc_context_t *context,
    dc_loglevel_t loglevel,
    const char *file,
    unsigned int line,
    const char *function,
    const char *message,
    void *userdata)
{
    (void) context;
    (void) file;
    (void) line;
    (void) function;
    (void) userdata;

    static const char *levels[] = {"NONE", "ERROR", "WARN", "INFO", "DEBUG", "ALL"};
    const char *level = (loglevel <= DC_LOGLEVEL_ALL) ? levels[loglevel] : "?";

    int android_level = ANDROID_LOG_INFO;
    if (loglevel <= DC_LOGLEVEL_ERROR) {
        android_level = ANDROID_LOG_ERROR;
    } else if (loglevel == DC_LOGLEVEL_WARNING) {
        android_level = ANDROID_LOG_WARN;
    }

    __android_log_print(android_level, LOG_TAG, "%s: %s", level, message);

    if (loglevel <= DC_LOGLEVEL_WARNING) {
        char line_buffer[LOG_TAIL_LINE_LEN];
        snprintf(line_buffer, sizeof(line_buffer), "%s: %s", level, message);
        log_tail_append(line_buffer);
    }
}

static int
status_from_java(jint value)
{
    if (value >= 0) {
        return DC_STATUS_SUCCESS;
    }
    return (dc_status_t) value;
}

static ble_bridge_t
bridge_from_userdata(void *userdata)
{
    return *(ble_bridge_t *) userdata;
}

static dc_status_t
ble_set_timeout(void *userdata, int timeout)
{
    ble_bridge_t bridge = bridge_from_userdata(userdata);
    jmethodID method = (*bridge.env)->GetStaticMethodID(
        bridge.env, bridge.native_class, "bleSetTimeout", "(I)I");
    if (method == NULL) {
        return DC_STATUS_IO;
    }
    return status_from_java(
        (*bridge.env)->CallStaticIntMethod(
            bridge.env, bridge.native_class, method, timeout));
}

static dc_status_t
ble_poll(void *userdata, int timeout)
{
    ble_bridge_t bridge = bridge_from_userdata(userdata);
    jmethodID method = (*bridge.env)->GetStaticMethodID(
        bridge.env, bridge.native_class, "blePoll", "(I)I");
    if (method == NULL) {
        return DC_STATUS_IO;
    }
    return status_from_java(
        (*bridge.env)->CallStaticIntMethod(
            bridge.env, bridge.native_class, method, timeout));
}

static dc_status_t
ble_read(void *userdata, void *data, size_t size, size_t *actual)
{
    ble_bridge_t bridge = bridge_from_userdata(userdata);
    jmethodID method = (*bridge.env)->GetStaticMethodID(
        bridge.env, bridge.native_class, "bleRead", "([B)I");
    if (method == NULL || data == NULL || size == 0) {
        return DC_STATUS_IO;
    }

    jbyteArray buffer = (*bridge.env)->NewByteArray(bridge.env, (jsize) size);
    if (buffer == NULL) {
        return DC_STATUS_NOMEMORY;
    }

    jint result = (*bridge.env)->CallStaticIntMethod(
        bridge.env, bridge.native_class, method, buffer);
    if (result < 0) {
        (*bridge.env)->DeleteLocalRef(bridge.env, buffer);
        return status_from_java(result);
    }

    jsize copied = result;
    if ((size_t) copied > size) {
        copied = (jsize) size;
    }
    (*bridge.env)->GetByteArrayRegion(
        bridge.env, buffer, 0, copied, (jbyte *) data);
    (*bridge.env)->DeleteLocalRef(bridge.env, buffer);
    if (actual) {
        *actual = (size_t) copied;
    }
    return DC_STATUS_SUCCESS;
}

static dc_status_t
ble_write(void *userdata, const void *data, size_t size, size_t *actual)
{
    ble_bridge_t bridge = bridge_from_userdata(userdata);
    jmethodID method = (*bridge.env)->GetStaticMethodID(
        bridge.env, bridge.native_class, "bleWrite", "([B)I");
    if (method == NULL || data == NULL) {
        return DC_STATUS_IO;
    }

    jbyteArray buffer = (*bridge.env)->NewByteArray(bridge.env, (jsize) size);
    if (buffer == NULL) {
        return DC_STATUS_NOMEMORY;
    }
    (*bridge.env)->SetByteArrayRegion(
        bridge.env, buffer, 0, (jsize) size, (const jbyte *) data);

    jint result = (*bridge.env)->CallStaticIntMethod(
        bridge.env, bridge.native_class, method, buffer);
    (*bridge.env)->DeleteLocalRef(bridge.env, buffer);
    if (result < 0) {
        return status_from_java(result);
    }
    if (actual) {
        *actual = (size_t) result;
    }
    return DC_STATUS_SUCCESS;
}

static dc_status_t
ble_ioctl(void *userdata, unsigned int request, void *data, size_t size)
{
    if (request != DC_IOCTL_BLE_GET_NAME) {
        return DC_STATUS_UNSUPPORTED;
    }
    if (data == NULL || size == 0) {
        return DC_STATUS_INVALIDARGS;
    }

    ble_bridge_t bridge = bridge_from_userdata(userdata);
    jmethodID method = (*bridge.env)->GetStaticMethodID(
        bridge.env, bridge.native_class, "bleGetName", "()Ljava/lang/String;");
    if (method == NULL) {
        return DC_STATUS_IO;
    }

    jstring name = (jstring) (*bridge.env)->CallStaticObjectMethod(
        bridge.env, bridge.native_class, method);
    if (name == NULL) {
        ((char *) data)[0] = '\0';
        return DC_STATUS_SUCCESS;
    }

    const char *utf = (*bridge.env)->GetStringUTFChars(bridge.env, name, NULL);
    if (utf == NULL) {
        (*bridge.env)->DeleteLocalRef(bridge.env, name);
        return DC_STATUS_NOMEMORY;
    }
    strncpy((char *) data, utf, size - 1);
    ((char *) data)[size - 1] = '\0';
    (*bridge.env)->ReleaseStringUTFChars(bridge.env, name, utf);
    (*bridge.env)->DeleteLocalRef(bridge.env, name);
    return DC_STATUS_SUCCESS;
}

static dc_status_t
ble_purge(void *userdata, dc_direction_t direction)
{
    (void) direction;
    ble_bridge_t bridge = bridge_from_userdata(userdata);
    jmethodID method = (*bridge.env)->GetStaticMethodID(
        bridge.env, bridge.native_class, "blePurge", "()I");
    if (method == NULL) {
        return DC_STATUS_IO;
    }
    return status_from_java(
        (*bridge.env)->CallStaticIntMethod(bridge.env, bridge.native_class, method));
}

static dc_status_t
ble_sleep(void *userdata, unsigned int milliseconds)
{
    ble_bridge_t bridge = bridge_from_userdata(userdata);
    jmethodID method = (*bridge.env)->GetStaticMethodID(
        bridge.env, bridge.native_class, "bleSleep", "(I)I");
    if (method == NULL) {
        return DC_STATUS_IO;
    }
    return status_from_java(
        (*bridge.env)->CallStaticIntMethod(
            bridge.env, bridge.native_class, method, (jint) milliseconds));
}

static dc_status_t
ble_close(void *userdata)
{
    ble_bridge_t bridge = bridge_from_userdata(userdata);
    jmethodID method = (*bridge.env)->GetStaticMethodID(
        bridge.env, bridge.native_class, "bleClose", "()I");
    if (method == NULL) {
        return DC_STATUS_SUCCESS;
    }
    return status_from_java(
        (*bridge.env)->CallStaticIntMethod(bridge.env, bridge.native_class, method));
}

static int
cancel_cb(void *userdata)
{
    download_state_t *state = (download_state_t *) userdata;
    jclass native_class = (*state->env)->FindClass(
        state->env, "cc/fishese/divelog/DiveComputerNative");
    if (native_class == NULL) {
        return state->cancelled;
    }
    jmethodID method = (*state->env)->GetStaticMethodID(
        state->env, native_class, "isCancelRequested", "()Z");
    if (method == NULL) {
        (*state->env)->DeleteLocalRef(state->env, native_class);
        return state->cancelled;
    }
    jboolean cancelled = (*state->env)->CallStaticBooleanMethod(
        state->env, native_class, method);
    (*state->env)->DeleteLocalRef(state->env, native_class);
    if (cancelled) {
        state->cancelled = 1;
    }
    return state->cancelled;
}

static void
event_cb(dc_device_t *device, dc_event_type_t event, const void *data, void *userdata)
{
    download_state_t *state = (download_state_t *) userdata;
    (void) device;

    if (event == DC_EVENT_DEVINFO && data != NULL && state->on_devinfo != NULL) {
        const dc_event_devinfo_t *devinfo = (const dc_event_devinfo_t *) data;
        (*state->env)->CallVoidMethod(
            state->env,
            state->collector,
            state->on_devinfo,
            (jint) devinfo->model,
            (jint) devinfo->firmware,
            (jint) devinfo->serial);
    } else if (event == DC_EVENT_PROGRESS && data != NULL && state->on_progress != NULL) {
        const dc_event_progress_t *progress = (const dc_event_progress_t *) data;
        (*state->env)->CallVoidMethod(
            state->env,
            state->collector,
            state->on_progress,
            (jint) progress->current,
            (jint) progress->maximum);
    }
}

static int
dive_cb(
    const unsigned char *data,
    unsigned int size,
    const unsigned char *fingerprint,
    unsigned int fsize,
    void *userdata)
{
    download_state_t *state = (download_state_t *) userdata;
    if (state->on_dive == NULL || data == NULL) {
        return 0;
    }

    jbyteArray dive = (*state->env)->NewByteArray(state->env, (jsize) size);
    jbyteArray fp = (*state->env)->NewByteArray(state->env, (jsize) fsize);
    if (dive == NULL || fp == NULL) {
        if (dive) {
            (*state->env)->DeleteLocalRef(state->env, dive);
        }
        if (fp) {
            (*state->env)->DeleteLocalRef(state->env, fp);
        }
        return 0;
    }

    (*state->env)->SetByteArrayRegion(
        state->env, dive, 0, (jsize) size, (const jbyte *) data);
    if (fingerprint != NULL && fsize > 0) {
        (*state->env)->SetByteArrayRegion(
            state->env, fp, 0, (jsize) fsize, (const jbyte *) fingerprint);
    }

    jobject parsed = NULL;
    if (state->context != NULL && state->descriptor != NULL && state->parsed_class != NULL) {
        parsed = parse_dive(
            state->env,
            state->context,
            state->descriptor,
            state->device,
            data,
            (size_t) size,
            state->parsed_class);
    }

    (*state->env)->CallVoidMethod(
        state->env, state->collector, state->on_dive, dive, fp, parsed);
    (*state->env)->DeleteLocalRef(state->env, dive);
    (*state->env)->DeleteLocalRef(state->env, fp);
    if (parsed) {
        (*state->env)->DeleteLocalRef(state->env, parsed);
    }

    state->dive_count++;
    if (state->dive_limit > 0 && state->dive_count >= state->dive_limit) {
        return 0;
    }
    return 1;
}

static const char *
divemode_name(dc_divemode_t mode)
{
    switch (mode) {
    case DC_DIVEMODE_FREEDIVE:
        return "freedive";
    case DC_DIVEMODE_GAUGE:
        return "gauge";
    case DC_DIVEMODE_OC:
        return "oc";
    case DC_DIVEMODE_CCR:
        return "ccr";
    case DC_DIVEMODE_SCR:
        return "scr";
    default:
        return "unknown";
    }
}

typedef struct {
    unsigned int sample_count;
    unsigned int last_time_ms;
    unsigned int times[PROFILE_CAPTURE_MAX];
    double depths[PROFILE_CAPTURE_MAX];
    double temperatures[PROFILE_CAPTURE_MAX];
    unsigned char has_sample_temperature[PROFILE_CAPTURE_MAX];
    double pressures[PROFILE_CAPTURE_MAX][PROFILE_TANK_MAX];
    unsigned char has_sample_pressure[PROFILE_CAPTURE_MAX][PROFILE_TANK_MAX];
    unsigned int n_points;
    int has_pending_temperature;
    unsigned int pending_temperature_time;
    double pending_temperature;
    double pending_pressures[PROFILE_TANK_MAX];
    unsigned int pending_pressure_times[PROFILE_TANK_MAX];
    unsigned char has_pending_pressure[PROFILE_TANK_MAX];
    int has_temperature;
    double temperature_min;
    double temperature_max;
    /*
     * Shearwater GPS arrives as a sample rather than a parser field, on the
     * first and last sample of the dive. Keep the first as the entry fix and
     * the most recent as the exit fix.
     */
    int has_entry_location;
    int has_exit_location;
    double entry_latitude;
    double entry_longitude;
    double exit_latitude;
    double exit_longitude;
} sample_collect_t;

static void
sample_cb(dc_sample_type_t type, const dc_sample_value_t *value, void *userdata)
{
    sample_collect_t *state = (sample_collect_t *) userdata;
    if (value == NULL || state == NULL) {
        return;
    }

    if (type == DC_SAMPLE_TIME) {
        state->last_time_ms = value->time;
        state->sample_count++;
        return;
    }

    if (type == DC_SAMPLE_LOCATION) {
        if (!state->has_entry_location) {
            state->has_entry_location = 1;
            state->entry_latitude = value->location.latitude;
            state->entry_longitude = value->location.longitude;
        } else {
            state->has_exit_location = 1;
            state->exit_latitude = value->location.latitude;
            state->exit_longitude = value->location.longitude;
        }
        return;
    }

    if (type == DC_SAMPLE_DEPTH && state->n_points < PROFILE_CAPTURE_MAX) {
        unsigned int index = state->n_points;
        state->times[index] = state->last_time_ms;
        state->depths[index] = value->depth;
        if (state->has_pending_temperature
            && state->pending_temperature_time == state->last_time_ms) {
            state->temperatures[index] = state->pending_temperature;
            state->has_sample_temperature[index] = 1;
            state->has_pending_temperature = 0;
        }
        for (unsigned int tank = 0; tank < PROFILE_TANK_MAX; ++tank) {
            if (state->has_pending_pressure[tank]
                && state->pending_pressure_times[tank] == state->last_time_ms) {
                state->pressures[index][tank] = state->pending_pressures[tank];
                state->has_sample_pressure[index][tank] = 1;
                state->has_pending_pressure[tank] = 0;
            }
        }
        state->n_points++;
        return;
    }

    if (type == DC_SAMPLE_TEMPERATURE && isfinite(value->temperature)) {
        const double temperature = value->temperature;
        if (!state->has_temperature) {
            state->has_temperature = 1;
            state->temperature_min = temperature;
            state->temperature_max = temperature;
        } else {
            if (temperature < state->temperature_min) {
                state->temperature_min = temperature;
            }
            if (temperature > state->temperature_max) {
                state->temperature_max = temperature;
            }
        }

        if (state->n_points > 0
            && state->times[state->n_points - 1] == state->last_time_ms) {
            state->temperatures[state->n_points - 1] = temperature;
            state->has_sample_temperature[state->n_points - 1] = 1;
        } else {
            state->has_pending_temperature = 1;
            state->pending_temperature_time = state->last_time_ms;
            state->pending_temperature = temperature;
        }
        return;
    }

    if (type == DC_SAMPLE_PRESSURE
        && value->pressure.tank < PROFILE_TANK_MAX
        && isfinite(value->pressure.value)) {
        const unsigned int tank = value->pressure.tank;
        const double pressure = value->pressure.value;
        if (state->n_points > 0
            && state->times[state->n_points - 1] == state->last_time_ms) {
            state->pressures[state->n_points - 1][tank] = pressure;
            state->has_sample_pressure[state->n_points - 1][tank] = 1;
        } else {
            state->pending_pressures[tank] = pressure;
            state->pending_pressure_times[tank] = state->last_time_ms;
            state->has_pending_pressure[tank] = 1;
        }
    }
}

static const char *
water_type_name(dc_water_t type)
{
    switch (type) {
    case DC_WATER_FRESH:
        return "fresh";
    case DC_WATER_SALT:
        return "salt";
    default:
        return "unknown";
    }
}

static const char *
decomodel_name(dc_decomodel_type_t type)
{
    switch (type) {
    case DC_DECOMODEL_NONE:
        return "none";
    case DC_DECOMODEL_BUHLMANN:
        return "buhlmann";
    case DC_DECOMODEL_VPM:
        return "vpm";
    case DC_DECOMODEL_RGBM:
        return "rgbm";
    case DC_DECOMODEL_DCIEM:
        return "dciem";
    default:
        return "unknown";
    }
}

static void
append_profile_point(
    JNIEnv *env,
    jobject parsed,
    jmethodID add_profile,
    jmethodID add_profile_pressure,
    sample_collect_t *samples,
    unsigned int source_index,
    unsigned int output_index)
{
    (*env)->CallVoidMethod(
        env,
        parsed,
        add_profile,
        (jint) samples->times[source_index],
        (jdouble) samples->depths[source_index],
        samples->has_sample_temperature[source_index]
            ? (jdouble) samples->temperatures[source_index]
            : (jdouble) NAN);

    for (unsigned int tank = 0; tank < PROFILE_TANK_MAX; ++tank) {
        if (samples->has_sample_pressure[source_index][tank]) {
            (*env)->CallVoidMethod(
                env,
                parsed,
                add_profile_pressure,
                (jint) output_index,
                (jint) tank,
                (jdouble) samples->pressures[source_index][tank]);
        }
    }
}

static void
append_profile_points(
    JNIEnv *env,
    jobject parsed,
    jmethodID add_profile,
    jmethodID add_profile_pressure,
    sample_collect_t *samples)
{
    if (samples->n_points == 0) {
        return;
    }

    unsigned int step = 1;
    if (samples->n_points > PROFILE_OUTPUT_MAX) {
        step = samples->n_points / PROFILE_OUTPUT_MAX;
        if (step == 0) {
            step = 1;
        }
    }

    unsigned int output_index = 0;
    for (unsigned int i = 0; i < samples->n_points; i += step) {
        append_profile_point(
            env, parsed, add_profile, add_profile_pressure, samples, i, output_index);
        output_index++;
    }

    unsigned int last = samples->n_points - 1;
    if (last % step != 0) {
        append_profile_point(
            env, parsed, add_profile, add_profile_pressure, samples, last, output_index);
    }
}

static jobject
parse_dive(
    JNIEnv *env,
    dc_context_t *context,
    dc_descriptor_t *descriptor,
    dc_device_t *device,
    const unsigned char *data,
    size_t size,
    jclass parsed_class)
{
    jmethodID parsed_ctor = (*env)->GetMethodID(env, parsed_class, "<init>", "()V");
    jmethodID set_status = (*env)->GetMethodID(
        env, parsed_class, "setParseStatus", "(ILjava/lang/String;)V");
    jmethodID set_datetime = (*env)->GetMethodID(
        env, parsed_class, "setDatetime", "(Ljava/lang/String;)V");
    jmethodID set_datetime_timezone = (*env)->GetMethodID(
        env, parsed_class, "setDatetimeTimezoneOffsetSeconds", "(I)V");
    jmethodID set_divetime = (*env)->GetMethodID(
        env, parsed_class, "setDiveTimeSeconds", "(I)V");
    jmethodID set_maxdepth = (*env)->GetMethodID(
        env, parsed_class, "setMaxDepthM", "(D)V");
    jmethodID set_avgdepth = (*env)->GetMethodID(
        env, parsed_class, "setAvgDepthM", "(D)V");
    jmethodID set_tmin = (*env)->GetMethodID(
        env, parsed_class, "setTemperatureMinC", "(D)V");
    jmethodID set_tmax = (*env)->GetMethodID(
        env, parsed_class, "setTemperatureMaxC", "(D)V");
    jmethodID set_tsurf = (*env)->GetMethodID(
        env, parsed_class, "setTemperatureSurfaceC", "(D)V");
    jmethodID set_atm = (*env)->GetMethodID(
        env, parsed_class, "setAtmosphericBar", "(D)V");
    jmethodID set_mode = (*env)->GetMethodID(
        env, parsed_class, "setDiveMode", "(Ljava/lang/String;)V");
    jmethodID set_salinity = (*env)->GetMethodID(
        env, parsed_class, "setSalinity", "(Ljava/lang/String;D)V");
    jmethodID set_decomodel = (*env)->GetMethodID(
        env, parsed_class, "setDecompressionModel", "(Ljava/lang/String;III)V");
    jmethodID set_samples = (*env)->GetMethodID(
        env, parsed_class, "setSampleCount", "(I)V");
    jmethodID add_gas = (*env)->GetMethodID(
        env, parsed_class, "addGasMix", "(DDD)V");
    jmethodID add_tank = (*env)->GetMethodID(
        env, parsed_class, "addTank", "(DDIDDII)V");
    jmethodID add_profile = (*env)->GetMethodID(
        env, parsed_class, "addProfilePoint", "(IDD)V");
    jmethodID add_profile_pressure = (*env)->GetMethodID(
        env, parsed_class, "addProfilePressure", "(IID)V");
    jmethodID set_entry_location = (*env)->GetMethodID(
        env, parsed_class, "setEntryLocation", "(DD)V");
    jmethodID set_exit_location = (*env)->GetMethodID(
        env, parsed_class, "setExitLocation", "(DD)V");

    if (!parsed_ctor || !set_status || !set_datetime || !set_datetime_timezone || !set_divetime
        || !set_maxdepth || !set_avgdepth || !set_tmin || !set_tmax
        || !set_tsurf || !set_atm || !set_mode || !set_salinity
        || !set_decomodel || !set_samples || !add_gas || !add_tank
        || !add_profile || !add_profile_pressure
        || !set_entry_location || !set_exit_location) {
        return NULL;
    }

    jobject parsed = (*env)->NewObject(env, parsed_class, parsed_ctor);
    if (parsed == NULL) {
        return NULL;
    }

    dc_parser_t *parser = NULL;
    dc_status_t status = DC_STATUS_SUCCESS;
    if (device != NULL) {
        status = dc_parser_new(&parser, device, data, size);
    } else {
        status = dc_parser_new2(&parser, context, descriptor, data, size);
    }

    if (status != DC_STATUS_SUCCESS || parser == NULL) {
        jstring message = (*env)->NewStringUTF(env, status_message(status));
        (*env)->CallVoidMethod(env, parsed, set_status, (jint) status, message);
        (*env)->DeleteLocalRef(env, message);
        return parsed;
    }

    dc_datetime_t dt;
    memset(&dt, 0, sizeof(dt));
    dt.timezone = DC_TIMEZONE_NONE;
    status = dc_parser_get_datetime(parser, &dt);
    if (status == DC_STATUS_SUCCESS) {
        char datetime[40];
        snprintf(
            datetime,
            sizeof(datetime),
            "%04d-%02d-%02dT%02d:%02d:%02d",
            dt.year,
            dt.month,
            dt.day,
            dt.hour,
            dt.minute,
            dt.second);
        jstring datetime_str = (*env)->NewStringUTF(env, datetime);
        (*env)->CallVoidMethod(env, parsed, set_datetime, datetime_str);
        if (dt.timezone != DC_TIMEZONE_NONE) {
            (*env)->CallVoidMethod(env, parsed, set_datetime_timezone, (jint) dt.timezone);
        }
        (*env)->DeleteLocalRef(env, datetime_str);
    }

    unsigned int divetime = 0;
    if (dc_parser_get_field(parser, DC_FIELD_DIVETIME, 0, &divetime) == DC_STATUS_SUCCESS) {
        (*env)->CallVoidMethod(env, parsed, set_divetime, (jint) divetime);
    }

    double maxdepth = 0.0;
    if (dc_parser_get_field(parser, DC_FIELD_MAXDEPTH, 0, &maxdepth) == DC_STATUS_SUCCESS) {
        (*env)->CallVoidMethod(env, parsed, set_maxdepth, (jdouble) maxdepth);
    }

    double avgdepth = 0.0;
    if (dc_parser_get_field(parser, DC_FIELD_AVGDEPTH, 0, &avgdepth) == DC_STATUS_SUCCESS) {
        (*env)->CallVoidMethod(env, parsed, set_avgdepth, (jdouble) avgdepth);
    }

    int has_temperature_min = 0;
    int has_temperature_max = 0;
    double temperature = 0.0;
    if (dc_parser_get_field(parser, DC_FIELD_TEMPERATURE_MINIMUM, 0, &temperature)
        == DC_STATUS_SUCCESS) {
        (*env)->CallVoidMethod(env, parsed, set_tmin, (jdouble) temperature);
        has_temperature_min = 1;
    }
    if (dc_parser_get_field(parser, DC_FIELD_TEMPERATURE_MAXIMUM, 0, &temperature)
        == DC_STATUS_SUCCESS) {
        (*env)->CallVoidMethod(env, parsed, set_tmax, (jdouble) temperature);
        has_temperature_max = 1;
    }
    if (dc_parser_get_field(parser, DC_FIELD_TEMPERATURE_SURFACE, 0, &temperature)
        == DC_STATUS_SUCCESS) {
        (*env)->CallVoidMethod(env, parsed, set_tsurf, (jdouble) temperature);
    }

    double atmospheric = 0.0;
    if (dc_parser_get_field(parser, DC_FIELD_ATMOSPHERIC, 0, &atmospheric)
        == DC_STATUS_SUCCESS) {
        (*env)->CallVoidMethod(env, parsed, set_atm, (jdouble) atmospheric);
    }

    dc_salinity_t salinity;
    memset(&salinity, 0, sizeof(salinity));
    if (dc_parser_get_field(parser, DC_FIELD_SALINITY, 0, &salinity)
        == DC_STATUS_SUCCESS) {
        jstring water_type = (*env)->NewStringUTF(env, water_type_name(salinity.type));
        (*env)->CallVoidMethod(
            env, parsed, set_salinity, water_type, (jdouble) salinity.density);
        (*env)->DeleteLocalRef(env, water_type);
    }

    dc_decomodel_t decomodel;
    memset(&decomodel, 0, sizeof(decomodel));
    if (dc_parser_get_field(parser, DC_FIELD_DECOMODEL, 0, &decomodel)
        == DC_STATUS_SUCCESS) {
        int gf_low = -1;
        int gf_high = -1;
        if (decomodel.type == DC_DECOMODEL_BUHLMANN) {
            gf_low = (int) decomodel.params.gf.low;
            gf_high = (int) decomodel.params.gf.high;
        }
        jstring model_type = (*env)->NewStringUTF(env, decomodel_name(decomodel.type));
        (*env)->CallVoidMethod(
            env,
            parsed,
            set_decomodel,
            model_type,
            (jint) decomodel.conservatism,
            (jint) gf_low,
            (jint) gf_high);
        (*env)->DeleteLocalRef(env, model_type);
    }

    dc_divemode_t divemode = DC_DIVEMODE_OC;
    if (dc_parser_get_field(parser, DC_FIELD_DIVEMODE, 0, &divemode) == DC_STATUS_SUCCESS) {
        jstring mode_str = (*env)->NewStringUTF(env, divemode_name(divemode));
        (*env)->CallVoidMethod(env, parsed, set_mode, mode_str);
        (*env)->DeleteLocalRef(env, mode_str);
    }

    unsigned int ngases = 0;
    if (dc_parser_get_field(parser, DC_FIELD_GASMIX_COUNT, 0, &ngases) == DC_STATUS_SUCCESS) {
        for (unsigned int i = 0; i < ngases; ++i) {
            dc_gasmix_t gasmix;
            memset(&gasmix, 0, sizeof(gasmix));
            if (dc_parser_get_field(parser, DC_FIELD_GASMIX, i, &gasmix) == DC_STATUS_SUCCESS) {
                (*env)->CallVoidMethod(
                    env,
                    parsed,
                    add_gas,
                    (jdouble) gasmix.oxygen,
                    (jdouble) gasmix.helium,
                    (jdouble) gasmix.nitrogen);
            }
        }
    }

    unsigned int ntanks = 0;
    if (dc_parser_get_field(parser, DC_FIELD_TANK_COUNT, 0, &ntanks) == DC_STATUS_SUCCESS) {
        for (unsigned int i = 0; i < ntanks; ++i) {
            dc_tank_t tank;
            memset(&tank, 0, sizeof(tank));
            if (dc_parser_get_field(parser, DC_FIELD_TANK, i, &tank) == DC_STATUS_SUCCESS) {
                int gasmix_index =
                    tank.gasmix == DC_GASMIX_UNKNOWN ? -1 : (int) tank.gasmix;
                (*env)->CallVoidMethod(
                    env,
                    parsed,
                    add_tank,
                    (jdouble) tank.beginpressure,
                    (jdouble) tank.endpressure,
                    (jint) gasmix_index,
                    (jdouble) tank.volume,
                    (jdouble) tank.workpressure,
                    (jint) tank.type,
                    (jint) tank.usage);
            }
        }
    }

    sample_collect_t samples;
    memset(&samples, 0, sizeof(samples));
    status = dc_parser_samples_foreach(parser, sample_cb, &samples);
    if (status == DC_STATUS_SUCCESS) {
        (*env)->CallVoidMethod(env, parsed, set_samples, (jint) samples.sample_count);
        append_profile_points(
            env, parsed, add_profile, add_profile_pressure, &samples);
        if (samples.has_temperature) {
            if (!has_temperature_min) {
                (*env)->CallVoidMethod(
                    env, parsed, set_tmin, (jdouble) samples.temperature_min);
            }
            if (!has_temperature_max) {
                (*env)->CallVoidMethod(
                    env, parsed, set_tmax, (jdouble) samples.temperature_max);
            }
        }
        if (samples.has_entry_location) {
            (*env)->CallVoidMethod(
                env,
                parsed,
                set_entry_location,
                (jdouble) samples.entry_latitude,
                (jdouble) samples.entry_longitude);
        }
        if (samples.has_exit_location) {
            (*env)->CallVoidMethod(
                env,
                parsed,
                set_exit_location,
                (jdouble) samples.exit_latitude,
                (jdouble) samples.exit_longitude);
        }
    }

    jstring ok_message = (*env)->NewStringUTF(env, status_message(status));
    (*env)->CallVoidMethod(env, parsed, set_status, (jint) status, ok_message);
    (*env)->DeleteLocalRef(env, ok_message);

    dc_parser_destroy(parser);
    return parsed;
}

static dc_status_t
find_descriptor(dc_descriptor_t **out, const char *product_name)
{
    dc_iterator_t *iterator = NULL;
    dc_status_t rc = dc_descriptor_iterator_new(&iterator, NULL);
    if (rc != DC_STATUS_SUCCESS) {
        return rc;
    }

    dc_descriptor_t *match = NULL;
    dc_descriptor_t *descriptor = NULL;
    while ((rc = dc_iterator_next(iterator, &descriptor)) == DC_STATUS_SUCCESS) {
        const char *vendor = dc_descriptor_get_vendor(descriptor);
        const char *product = dc_descriptor_get_product(descriptor);
        unsigned int transports = dc_descriptor_get_transports(descriptor);
        int vendor_ok = vendor && strcasecmp(vendor, "Shearwater") == 0;
        int product_ok =
            product && product_name && strcasecmp(product, product_name) == 0;
        int ble_ok = (transports & DC_TRANSPORT_BLE) != 0;

        if (vendor_ok && product_ok && ble_ok) {
            match = descriptor;
            break;
        }
        dc_descriptor_free(descriptor);
    }

    dc_iterator_free(iterator);
    if (match == NULL) {
        return DC_STATUS_UNSUPPORTED;
    }
    *out = match;
    return DC_STATUS_SUCCESS;
}

static const char *
status_message(dc_status_t status)
{
    switch (status) {
    case DC_STATUS_SUCCESS:
        return "Success";
    case DC_STATUS_UNSUPPORTED:
        return "Unsupported operation";
    case DC_STATUS_INVALIDARGS:
        return "Invalid arguments";
    case DC_STATUS_NOMEMORY:
        return "Out of memory";
    case DC_STATUS_NODEVICE:
        return "No device found";
    case DC_STATUS_NOACCESS:
        return "Access denied";
    case DC_STATUS_IO:
        return "Input/output error";
    case DC_STATUS_TIMEOUT:
        return "Timeout";
    case DC_STATUS_PROTOCOL:
        return "Protocol error";
    case DC_STATUS_DATAFORMAT:
        return "Data format error";
    case DC_STATUS_CANCELLED:
        return "Cancelled";
    default:
        return "Unknown error";
    }
}

static jobject
failure_result(JNIEnv *env, jclass result_class, jmethodID result_fail, dc_status_t status, const char *message)
{
    jstring message_str = (*env)->NewStringUTF(env, message);
    return (*env)->CallStaticObjectMethod(
        env, result_class, result_fail, (jint) status, message_str);
}

JNIEXPORT jint JNICALL
JNI_OnLoad(JavaVM *vm, void *reserved)
{
    (void) reserved;
    g_jvm = vm;
    return JNI_VERSION_1_6;
}

JNIEXPORT jstring JNICALL
Java_cc_fishese_divelog_DiveComputerNative_libdivecomputerVersion(
    JNIEnv *env,
    jclass clazz)
{
    (void) clazz;
    return (*env)->NewStringUTF(env, dc_version(NULL));
}

JNIEXPORT jobject JNICALL
Java_cc_fishese_divelog_DiveComputerNative_nativeDownload(
    JNIEnv *env,
    jclass clazz,
    jstring product_name,
    jint limit,
    jbyteArray fingerprint)
{
    jclass result_class = (*env)->FindClass(
        env, "cc/fishese/divelog/DiveComputerNative$DownloadResult");
    jclass raw_dive_class = (*env)->FindClass(
        env, "cc/fishese/divelog/DiveComputerNative$RawDive");
    jclass parsed_class = (*env)->FindClass(
        env, "cc/fishese/divelog/DiveComputerNative$ParsedDive");
    jclass arraylist_class = (*env)->FindClass(env, "java/util/ArrayList");
    jclass collector_class = (*env)->FindClass(
        env, "cc/fishese/divelog/DiveComputerDownloadCollector");

    if (!result_class || !raw_dive_class || !parsed_class || !arraylist_class
        || !collector_class) {
        return NULL;
    }

    jmethodID result_fail = (*env)->GetStaticMethodID(
        env,
        result_class,
        "failure",
        "(ILjava/lang/String;)Lcc/fishese/divelog/DiveComputerNative$DownloadResult;");
    jmethodID result_ctor = (*env)->GetMethodID(
        env,
        result_class,
        "<init>",
        "(ILjava/lang/String;Ljava/lang/String;Ljava/lang/String;IIIILjava/util/List;Ljava/lang/String;)V");
    jmethodID raw_ctor = (*env)->GetMethodID(
        env,
        raw_dive_class,
        "<init>",
        "([B[BLcc/fishese/divelog/DiveComputerNative$ParsedDive;)V");
    jmethodID arraylist_ctor = (*env)->GetMethodID(env, arraylist_class, "<init>", "()V");
    jmethodID arraylist_add = (*env)->GetMethodID(
        env, arraylist_class, "add", "(Ljava/lang/Object;)Z");
    jmethodID collector_ctor = (*env)->GetMethodID(env, collector_class, "<init>", "()V");
    jmethodID on_devinfo = (*env)->GetMethodID(env, collector_class, "onDevInfo", "(III)V");
    jmethodID on_dive = (*env)->GetMethodID(
        env,
        collector_class,
        "onDive",
        "([B[BLcc/fishese/divelog/DiveComputerNative$ParsedDive;)V");
    jmethodID on_progress = (*env)->GetMethodID(env, collector_class, "onProgress", "(II)V");
    jmethodID dive_count_method = (*env)->GetMethodID(env, collector_class, "diveCount", "()I");
    jmethodID dive_at = (*env)->GetMethodID(env, collector_class, "diveAt", "(I)[B");
    jmethodID fp_at = (*env)->GetMethodID(env, collector_class, "fingerprintAt", "(I)[B");
    jmethodID parsed_at = (*env)->GetMethodID(
        env,
        collector_class,
        "parsedAt",
        "(I)Lcc/fishese/divelog/DiveComputerNative$ParsedDive;");
    jmethodID model_get = (*env)->GetMethodID(env, collector_class, "model", "()I");
    jmethodID firmware_get = (*env)->GetMethodID(env, collector_class, "firmware", "()I");
    jmethodID serial_get = (*env)->GetMethodID(env, collector_class, "serial", "()I");

    if (!result_fail || !result_ctor || !raw_ctor || !arraylist_ctor || !arraylist_add
        || !collector_ctor || !on_devinfo || !on_dive || !on_progress
        || !dive_count_method || !dive_at || !fp_at || !parsed_at || !model_get
        || !firmware_get || !serial_get) {
        return NULL;
    }

    if (product_name == NULL) {
        return failure_result(
            env, result_class, result_fail, DC_STATUS_INVALIDARGS, "Product name is required.");
    }

    const char *product = (*env)->GetStringUTFChars(env, product_name, NULL);
    if (product == NULL) {
        return failure_result(
            env, result_class, result_fail, DC_STATUS_NOMEMORY, "Unable to read product name.");
    }

    jobject collector = (*env)->NewObject(env, collector_class, collector_ctor);
    jobject dive_list = (*env)->NewObject(env, arraylist_class, arraylist_ctor);

    download_state_t state;
    memset(&state, 0, sizeof(state));
    state.env = env;
    state.collector = collector;
    state.on_devinfo = on_devinfo;
    state.on_dive = on_dive;
    state.on_progress = on_progress;
    /* limit <= 0 means unlimited (full import); positive values cap dive_cb. */
    state.dive_limit = limit > 0 ? (unsigned int) limit : 0;
    state.dive_count = 0;
    state.cancelled = 0;
    state.parsed_class = parsed_class;

    dc_context_t *context = NULL;
    dc_descriptor_t *descriptor = NULL;
    dc_iostream_t *iostream = NULL;
    dc_device_t *device = NULL;
    dc_status_t status = DC_STATUS_SUCCESS;
    dc_family_t family = DC_FAMILY_SHEARWATER_PETREL;
    const char *vendor_cstr = "Shearwater";
    char product_copy[64];
    strncpy(product_copy, product, sizeof(product_copy) - 1);
    product_copy[sizeof(product_copy) - 1] = '\0';

    ble_bridge_t bridge;
    bridge.env = env;
    bridge.native_class = clazz;

    const dc_custom_cbs_t callbacks = {
        .set_timeout = ble_set_timeout,
        .set_break = NULL,
        .set_dtr = NULL,
        .set_rts = NULL,
        .get_lines = NULL,
        .get_available = NULL,
        .configure = NULL,
        .poll = ble_poll,
        .read = ble_read,
        .write = ble_write,
        .ioctl = ble_ioctl,
        .flush = NULL,
        .purge = ble_purge,
        .sleep = ble_sleep,
        .close = ble_close,
    };

    log_tail_reset();

    status = dc_context_new(&context);
    if (status != DC_STATUS_SUCCESS) {
        goto finish;
    }

    dc_context_set_loglevel(context, DC_LOGLEVEL_WARNING);
    dc_context_set_logfunc(context, dc_log_cb, NULL);

    status = find_descriptor(&descriptor, product);
    if (status != DC_STATUS_SUCCESS) {
        goto finish;
    }

    vendor_cstr = dc_descriptor_get_vendor(descriptor);
    family = dc_descriptor_get_type(descriptor);

    status = dc_custom_open(&iostream, context, DC_TRANSPORT_BLE, &callbacks, &bridge);
    if (status != DC_STATUS_SUCCESS) {
        goto finish;
    }

    status = dc_device_open(&device, context, descriptor, iostream);
    if (status != DC_STATUS_SUCCESS) {
        goto finish;
    }

    if (fingerprint != NULL) {
        jsize fp_size = (*env)->GetArrayLength(env, fingerprint);
        if (fp_size > 0) {
            jbyte *fp_bytes = (*env)->GetByteArrayElements(env, fingerprint, NULL);
            if (fp_bytes == NULL) {
                status = DC_STATUS_NOMEMORY;
                goto finish;
            }
            status = dc_device_set_fingerprint(
                device,
                (const unsigned char *) fp_bytes,
                (unsigned int) fp_size);
            (*env)->ReleaseByteArrayElements(env, fingerprint, fp_bytes, JNI_ABORT);
            if (status != DC_STATUS_SUCCESS) {
                goto finish;
            }
        }
    }

    dc_device_set_cancel(device, cancel_cb, &state);
    dc_device_set_events(
        device,
        DC_EVENT_DEVINFO | DC_EVENT_PROGRESS | DC_EVENT_WAITING,
        event_cb,
        &state);

    state.context = context;
    state.descriptor = descriptor;
    state.device = device;

    status = dc_device_foreach(device, dive_cb, &state);

finish:
    jint model = (*env)->CallIntMethod(env, collector, model_get);
    jint firmware = (*env)->CallIntMethod(env, collector, firmware_get);
    jint serial = (*env)->CallIntMethod(env, collector, serial_get);
    jint count = (*env)->CallIntMethod(env, collector, dive_count_method);
    for (jint i = 0; i < count; ++i) {
        jbyteArray dive = (jbyteArray) (*env)->CallObjectMethod(env, collector, dive_at, i);
        jbyteArray fp = (jbyteArray) (*env)->CallObjectMethod(env, collector, fp_at, i);
        jobject parsed = (*env)->CallObjectMethod(env, collector, parsed_at, i);

        jobject raw = (*env)->NewObject(env, raw_dive_class, raw_ctor, dive, fp, parsed);
        (*env)->CallBooleanMethod(env, dive_list, arraylist_add, raw);
        (*env)->DeleteLocalRef(env, dive);
        (*env)->DeleteLocalRef(env, fp);
        if (parsed) {
            (*env)->DeleteLocalRef(env, parsed);
        }
        (*env)->DeleteLocalRef(env, raw);
    }

    if (device) {
        dc_device_close(device);
    } else if (iostream) {
        dc_iostream_close(iostream);
    }

    char log_tail[LOG_TAIL_LINES * LOG_TAIL_LINE_LEN];
    log_tail_join(log_tail, sizeof(log_tail));

    jstring vendor_str = (*env)->NewStringUTF(env, vendor_cstr ? vendor_cstr : "Shearwater");
    jstring product_str = (*env)->NewStringUTF(env, product_copy);
    jstring message_str = (*env)->NewStringUTF(env, status_message(status));
    jstring log_str = (*env)->NewStringUTF(env, log_tail);

    jobject result = (*env)->NewObject(
        env,
        result_class,
        result_ctor,
        (jint) status,
        message_str,
        vendor_str,
        product_str,
        (jint) family,
        model,
        firmware,
        serial,
        dive_list,
        log_str);

    if (descriptor) {
        dc_descriptor_free(descriptor);
    }
    if (context) {
        dc_context_free(context);
    }
    (*env)->ReleaseStringUTFChars(env, product_name, product);
    return result;
}
