import {STATUS} from '../constants/constants';
import {
    ICallbackPayload,
    CallbackResponse,
    CallbackResponseData
} from '../types/callbacks';

export interface ProfileResources {
    __dash_server: number;
    __dash_client: number;
    __dash_upload: number;
    __dash_download: number;
    [key: string]: number;
}

export interface ProfileRecordOptions {
    id: string;
    status: number | string;
    result: CallbackResponse;
    inputs: any[];
    state?: any[] | null;
    usage?: ProfileResources;
}

export interface ServerTimingInfo {
    [name: string]: number;
}

export function parseServerTiming(headerValue: string | null): ServerTimingInfo {
    const timing: ServerTimingInfo = {};
    if (!headerValue) {
        return timing;
    }

    headerValue.split(',').forEach((header: string) => {
        const name = header.split(';')[0].trim();
        const dur = header.match(/;dur=([0-9.]+)/);

        if (dur && name) {
            timing[name] = Number(dur[1]);
        }
    });

    return timing;
}

export function createServerProfileResources(
    requestTime: number,
    requestBodyLength: number,
    responseHeaders: Headers
): ProfileResources {
    const contentLength = responseHeaders.get('Content-Length');
    const timingHeader = responseHeaders.get('Server-Timing');

    const resources: ProfileResources = {
        __dash_server: 0,
        __dash_client: Date.now() - requestTime,
        __dash_upload: requestBodyLength,
        __dash_download: contentLength ? Number(contentLength) : 0
    };

    const serverTiming = parseServerTiming(timingHeader);
    Object.assign(resources, serverTiming);

    return resources;
}

export function createClientsideProfileResources(totalTime: number): ProfileResources {
    return {
        __dash_server: totalTime,
        __dash_client: totalTime,
        __dash_upload: 0,
        __dash_download: 0
    };
}

export function createNoResponseProfileResources(): ProfileResources {
    return {
        __dash_server: 0,
        __dash_client: 0,
        __dash_upload: 0,
        __dash_download: 0
    };
}

export function buildProfileRecord(
    id: string,
    status: number | string,
    result: CallbackResponse,
    inputs: any[],
    state?: any[] | null,
    usage?: ProfileResources
): ProfileRecordOptions {
    return {
        id,
        status,
        result,
        inputs,
        state,
        usage
    };
}

export function parseCallbackResponse(
    data: CallbackResponseData,
    payload: ICallbackPayload
): CallbackResponse {
    const {multi, response} = data;

    if (multi) {
        return response as CallbackResponse;
    }

    const {output} = payload;
    const id = output.substr(0, output.lastIndexOf('.'));
    return {[id]: (response as CallbackResponse).props};
}

export function isSuccessStatus(status: number | string): boolean {
    return status === STATUS.OK;
}

export function isPreventUpdateStatus(status: number | string): boolean {
    return status === STATUS.PREVENT_UPDATE;
}

export function isErrorStatus(status: number | string): boolean {
    return (
        status !== STATUS.OK &&
        status !== STATUS.PREVENT_UPDATE
    );
}
