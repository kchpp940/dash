import React, {Component, useState, useMemo} from 'react';
import PropTypes from 'prop-types';
import {connect, useSelector, useDispatch} from 'react-redux';
import {JSONTree} from 'react-json-tree';
import {keys, values} from 'ramda';

import './CallbackProfilerContainer.css';
import {onError} from '../../../actions';
import {stringifyId} from '../../../actions/dependencies';

function formatDuration(usage) {
    if (!usage) {
        return 'N/A';
    }
    const clientTime = usage.__dash_client;
    const serverTime = usage.__dash_server;
    if (clientTime !== undefined) {
        return `${clientTime.toFixed(1)}ms`;
    }
    if (serverTime !== undefined) {
        return `${serverTime.toFixed(1)}ms`;
    }
    return 'N/A';
}

function formatTimestamp(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleTimeString();
}

function flattenInputs(inArray, final) {
    (inArray || []).forEach(inItem => {
        if (Array.isArray(inItem)) {
            flattenInputs(inItem, final);
        } else {
            const {id, property, value} = inItem;
            final[stringifyId(id) + '.' + property] = value;
        }
    });
    return final;
}

function flattenOutputs(res) {
    const outputs = {};
    for (const idStr in res) {
        for (const prop in res[idStr]) {
            outputs[idStr + '.' + prop] = res[idStr][prop];
        }
    }
    return outputs;
}

function cleanOutputId(outputId) {
    return outputId
        .replace(/(^\.\.|\.\.$)/g, '')
        .split('...')
        .reduce(
            (agg, next) =>
                agg.concat(
                    next.replace(/(.*\..*)(@.+)$/, (a, b) => b + ' (Duplicate)')
                ),
            []
        )
        .join('...');
}

function normalizeStatus(status) {
    if (typeof status === 'number') {
        if (status === 200) return 'SUCCESS';
        if (status === 204) return 'NO_UPDATE';
        return 'EXCEPTION';
    }
    if (typeof status === 'string') {
        switch (status) {
            case 'SUCCESS':
            case 'NO_UPDATE':
            case 'EXCEPTION':
                return status;
            case 'NO_RESPONSE':
            case 'CLIENTSIDE_ERROR':
                return 'EXCEPTION';
            default:
                return status;
        }
    }
    return 'N/A';
}

function HistoryItem({record, index}) {
    const [expanded, setExpanded] = useState(true);

    const inputs = useMemo(() => flattenInputs(record.inputs, {}), [record.inputs]);
    const states = useMemo(() => flattenInputs(record.state, {}), [record.state]);
    const outputs = useMemo(
        () => (record.result ? flattenOutputs(record.result) : {}),
        [record.result]
    );

    const hasInputs = keys(inputs).length > 0;
    const hasStates = keys(states).length > 0;
    const hasOutputs = keys(outputs).length > 0;

    const normalizedStatus = normalizeStatus(record.status);
    const isException = normalizedStatus === 'EXCEPTION';
    const exceptionMessage = isException ? record.result?.message : null;

    return (
        <div className='dash-profiler--history-item'>
            <div
                className='dash-profiler--history-item-header'
                onClick={() => setExpanded(!expanded)}
            >
                <div className='dash-profiler--history-item-info'>
                    <span className='dash-profiler--history-item-time'>
                        #{record.history.length - index} - {formatTimestamp(record.timestamp)}
                    </span>
                    <span className={`dash-profiler--status-badge ${normalizedStatus}`}>
                        {normalizedStatus}
                    </span>
                </div>
                <span className='dash-profiler--history-item-duration'>
                    {formatDuration(record.usage)}
                </span>
            </div>
            {expanded && (
                <div className='dash-profiler--history-item-body'>
                    {isException && exceptionMessage && (
                        <div className='dash-profiler--section'>
                            <div className='dash-profiler--section-title'>Error</div>
                            <div className='dash-profiler--error-message'>
                                {exceptionMessage}
                            </div>
                        </div>
                    )}
                    {hasInputs && (
                        <div className='dash-profiler--section'>
                            <div className='dash-profiler--section-title'>Inputs</div>
                            <JSONTree
                                data={inputs}
                                theme='summerfruit'
                                shouldExpandNode={(keyName, data, level) => level < 1}
                            />
                        </div>
                    )}
                    {hasStates && (
                        <div className='dash-profiler--section'>
                            <div className='dash-profiler--section-title'>State</div>
                            <JSONTree
                                data={states}
                                theme='summerfruit'
                                shouldExpandNode={(keyName, data, level) => level < 1}
                            />
                        </div>
                    )}
                    {!isException && hasOutputs && (
                        <div className='dash-profiler--section'>
                            <div className='dash-profiler--section-title'>Outputs</div>
                            <JSONTree
                                data={outputs}
                                theme='summerfruit'
                                shouldExpandNode={(keyName, data, level) => level < 1}
                            />
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

HistoryItem.propTypes = {
    record: PropTypes.object.isRequired,
    index: PropTypes.number.isRequired
};

function CallbackProfiler() {
    const profile = useSelector(state => state.profile);
    const dispatch = useDispatch();
    const [selectedCallback, setSelectedCallback] = useState(null);

    const callbackIds = useMemo(
        () => keys(profile.callbacks).sort(),
        [profile.callbacks]
    );

    const selectedProfile = selectedCallback
        ? profile.callbacks[selectedCallback]
        : null;

    const history = selectedProfile?.history || [];
    const reversedHistory = [...history].reverse();

    const handleClearAll = () => {
        dispatch({
            type: 'CLEAR_PROFILE_HISTORY',
            payload: {callbackId: null}
        });
    };

    const handleClearSelected = () => {
        if (selectedCallback) {
            dispatch({
                type: 'CLEAR_PROFILE_HISTORY',
                payload: {callbackId: selectedCallback}
            });
        }
    };

    if (callbackIds.length === 0) {
        return (
            <div className='dash-profiler--container'>
                <div className='dash-profiler--header'>
                    <div className='dash-profiler--title'>Callback Profiler</div>
                </div>
                <div className='dash-profiler--empty'>
                    <div>No callback executions recorded yet.</div>
                    <div>Trigger some callbacks to see their execution history.</div>
                </div>
            </div>
        );
    }

    return (
        <div className='dash-profiler--container'>
            <div className='dash-profiler--header'>
                <div className='dash-profiler--title'>Callback Profiler</div>
                <div className='dash-profiler--controls'>
                    {selectedCallback && (
                        <button
                            className='dash-profiler--button'
                            onClick={handleClearSelected}
                        >
                            Clear This
                        </button>
                    )}
                    <button
                        className='dash-profiler--button danger'
                        onClick={handleClearAll}
                    >
                        Clear All
                    </button>
                </div>
            </div>
            <div className='dash-profiler--main'>
                <div className='dash-profiler--sidebar'>
                    {callbackIds.map(cbId => {
                        const cbProfile = profile.callbacks[cbId];
                        const rawStatus = cbProfile?.status?.latest;
                        const status = normalizeStatus(rawStatus);
                        const count = cbProfile?.count || 0;
                        return (
                            <div
                                key={cbId}
                                className={`dash-profiler--list-item ${
                                    selectedCallback === cbId ? 'selected' : ''
                                }`}
                                onClick={() => setSelectedCallback(cbId)}
                            >
                                <div className='dash-profiler--callback-id'>
                                    {cleanOutputId(cbId)}
                                </div>
                                <div className='dash-profiler--callback-meta'>
                                    <span>{count} executions</span>
                                    <span className={`dash-profiler--status-badge ${status}`}>
                                        {status}
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
                <div className='dash-profiler--content'>
                    {!selectedCallback ? (
                        <div className='dash-profiler--empty'>
                            <div>Select a callback to view its execution history.</div>
                        </div>
                    ) : !history || history.length === 0 ? (
                        <div className='dash-profiler--empty'>
                            <div>No execution history for this callback.</div>
                            <div>Trigger this callback to see its execution details.</div>
                        </div>
                    ) : (
                        <>
                            <div className='dash-profiler--history-header'>
                                <div className='dash-profiler--history-title'>
                                    Execution History
                                </div>
                                <div className='dash-profiler--history-count'>
                                    {history.length} records
                                </div>
                            </div>
                            {reversedHistory.map((record, index) => (
                                <HistoryItem
                                    key={record.timestamp + '-' + index}
                                    record={{...record, history: reversedHistory}}
                                    index={index}
                                />
                            ))}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

CallbackProfiler.propTypes = {};

class UnconnectedCallbackProfilerContainer extends Component {
    constructor(props) {
        super(props);
        this.state = {hasError: false};
    }

    static getDerivedStateFromError(_) {
        return {hasError: true};
    }

    componentDidCatch(error, info) {
        const {dispatch} = this.props;
        dispatch(
            onError({
                myID: this.state.myID,
                type: 'frontEnd',
                error,
                info
            })
        );
    }

    render() {
        return this.state.hasError ? (
            <div className='dash-profiler--container'>
                <div className='dash-profiler--empty'>
                    <div>Oops! The callback profiler threw an error.</div>
                    <div>Check the error list for details.</div>
                </div>
            </div>
        ) : (
            <CallbackProfiler />
        );
    }
}

UnconnectedCallbackProfilerContainer.propTypes = {
    dispatch: PropTypes.func
};

const CallbackProfilerContainer = connect(null, dispatch => ({dispatch}))(
    UnconnectedCallbackProfilerContainer
);

export {CallbackProfilerContainer};
