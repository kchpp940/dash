import {clone} from 'ramda';

import {STATUSMAP} from '../constants/constants';

const MAX_HISTORY_LENGTH = 50;

const defaultProfile = {
    count: 0,
    total: 0,
    compute: 0,
    network: {
        time: 0,
        upload: 0,
        download: 0
    },
    resources: {},
    status: {
        latest: null
    },
    result: {},
    history: []
};

const defaultState = {
    updated: [],
    resources: {},
    callbacks: {},
    graphLayout: null
};

const profile = (state = defaultState, action) => {
    if (action.type === 'UPDATE_RESOURCE_USAGE') {
        const {id, usage, status, profiler} = action.payload;
        let statusMapped = STATUSMAP[status] || status;

        const newState = {
            updated: [id],
            resources: state.resources,
            callbacks: state.callbacks,
            graphLayout: state.graphLayout
        };

        newState.callbacks[id] =
            newState.callbacks[id] || clone(defaultProfile);

        const cb = newState.callbacks[id];
        const cbResources = cb.resources;
        const totalResources = newState.resources;

        cb.count += 1;
        cb.status.latest = statusMapped;
        cb.status[statusMapped] = (cb.status[statusMapped] || 0) + 1;
        cb.result = action.payload.result;
        cb.inputs = action.payload.inputs;
        cb.state = action.payload.state;

        const executionRecord = {
            id,
            timestamp: Date.now(),
            status: statusMapped,
            result: action.payload.result,
            inputs: action.payload.inputs,
            state: action.payload.state,
            usage: usage || {}
        };

        if (profiler) {
            if (profiler.result_type) {
                executionRecord.status = profiler.result_type;
                cb.status.latest = profiler.result_type;
            }
            if (profiler.timestamp) {
                executionRecord.timestamp = profiler.timestamp;
            }
            if (profiler.execution_time_ms !== undefined) {
                executionRecord.execution_time_ms = profiler.execution_time_ms;
            }
            if (profiler.exception) {
                executionRecord.exception = profiler.exception;
            }
            if (profiler.exception_message) {
                executionRecord.exception_message = profiler.exception_message;
            }
        }

        if (!cb.history) {
            cb.history = [];
        }
        cb.history.push(executionRecord);
        if (cb.history.length > MAX_HISTORY_LENGTH) {
            cb.history.shift();
        }

        if (usage) {
            const {
                __dash_client,
                __dash_server,
                __dash_upload,
                __dash_download,
                ...user
            } = usage;

            cb.total += __dash_client;
            cb.compute += __dash_server;
            cb.network.time += __dash_client - __dash_server;
            cb.network.upload += __dash_upload;
            cb.network.download += __dash_download;

            for (const r in user) {
                if (user.hasOwnProperty(r)) {
                    cbResources[r] = (cbResources[r] || 0) + user[r];
                    totalResources[r] = (totalResources[r] || 0) + user[r];
                }
            }
        }

        return newState;
    }

    if (action.type === 'CLEAR_PROFILE_HISTORY') {
        const {callbackId} = action.payload;
        const newState = {
            ...state,
            callbacks: clone(state.callbacks)
        };

        if (callbackId && newState.callbacks[callbackId]) {
            newState.callbacks[callbackId].history = [];
        } else {
            for (const id in newState.callbacks) {
                if (newState.callbacks.hasOwnProperty(id)) {
                    newState.callbacks[id].history = [];
                }
            }
        }

        return newState;
    }

    return state;
};

export default profile;
