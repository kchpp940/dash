import {expect} from 'chai';
import {describe, it} from 'mocha';

import {
    parseServerTiming,
    parseCallbackResponse,
    buildProfileRecord,
    createServerProfileResources,
    createClientsideProfileResources,
    createNoResponseProfileResources,
    isSuccessStatus,
    isPreventUpdateStatus,
    isErrorStatus
} from '../src/utils/profileUtils';

import {STATUS} from '../src/constants/constants';

describe('profileUtils', () => {
    describe('parseServerTiming', () => {
        it('parses empty header', () => {
            const result = parseServerTiming('');
            expect(result).to.eql({});
        });

        it('parses null header', () => {
            const result = parseServerTiming(null);
            expect(result).to.eql({});
        });

        it('parses single timing entry', () => {
            const result = parseServerTiming('__dash_server;dur=123.45');
            expect(result).to.eql({__dash_server: 123.45});
        });

        it('parses multiple timing entries', () => {
            const result = parseServerTiming(
                '__dash_server;dur=100,__dash_db;dur=50.5,__dash_cache;dur=20'
            );
            expect(result).to.eql({
                __dash_server: 100,
                __dash_db: 50.5,
                __dash_cache: 20
            });
        });

        it('handles whitespace in header', () => {
            const result = parseServerTiming(' __dash_server ; dur = 123.45 ');
            expect(result).to.eql({__dash_server: 123.45});
        });

        it('ignores entries without dur', () => {
            const result = parseServerTiming('__dash_server;desc="callback",__dash_db;dur=50');
            expect(result).to.eql({__dash_db: 50});
        });
    });

    describe('parseCallbackResponse', () => {
        it('parses multi=true response directly', () => {
            const data = {
                multi: true,
                response: {
                    'output-div': {children: 'test value'}
                }
            };
            const payload = {
                output: 'some-id.children',
                outputs: [],
                inputs: [],
                changedPropIds: [],
                parsedChangedPropsIds: []
            };

            const result = parseCallbackResponse(data, payload as any);
            expect(result).to.eql({
                'output-div': {children: 'test value'}
            });
        });

        it('parses multi=false response with props wrapper', () => {
            const data = {
                multi: false,
                response: {props: {children: 'single value'}}
            };
            const payload = {
                output: 'my-component.children',
                outputs: [],
                inputs: [],
                changedPropIds: [],
                parsedChangedPropsIds: []
            };

            const result = parseCallbackResponse(data, payload as any);
            expect(result).to.eql({
                'my-component': {children: 'single value'}
            });
        });

        it('parses partial no_update response (some keys missing)', () => {
            const data = {
                multi: true,
                response: {
                    'out1': {children: 'updated'}
                }
            };
            const payload = {
                output: 'out1.children',
                outputs: [],
                inputs: [],
                changedPropIds: [],
                parsedChangedPropsIds: []
            };

            const result = parseCallbackResponse(data, payload as any);
            expect(result).to.eql({
                'out1': {children: 'updated'}
            });
        });

        it('handles nested component ids with dots', () => {
            const data = {
                multi: false,
                response: {props: {value: 123}}
            };
            const payload = {
                output: 'parent.child.grandchild.value',
                outputs: [],
                inputs: [],
                changedPropIds: [],
                parsedChangedPropsIds: []
            };

            const result = parseCallbackResponse(data, payload as any);
            expect(result).to.eql({
                'parent.child.grandchild': {value: 123}
            });
        });
    });

    describe('buildProfileRecord', () => {
        it('builds record with all fields', () => {
            const result = buildProfileRecord(
                'test-id.value',
                STATUS.OK,
                {'my-id': {children: 'test'}},
                [{id: 'in1', property: 'value'}],
                [{id: 'state1', property: 'data'}],
                {
                    __dash_server: 100,
                    __dash_client: 150,
                    __dash_upload: 500,
                    __dash_download: 200
                }
            );

            expect(result).to.eql({
                id: 'test-id.value',
                status: STATUS.OK,
                result: {'my-id': {children: 'test'}},
                inputs: [{id: 'in1', property: 'value'}],
                state: [{id: 'state1', property: 'data'}],
                usage: {
                    __dash_server: 100,
                    __dash_client: 150,
                    __dash_upload: 500,
                    __dash_download: 200
                }
            });
        });

        it('builds record for 204 (PREVENT_UPDATE) status', () => {
            const result = buildProfileRecord(
                'my-output.children',
                STATUS.PREVENT_UPDATE,
                {},
                [],
                null,
                undefined
            );

            expect(result).to.eql({
                id: 'my-output.children',
                status: STATUS.PREVENT_UPDATE,
                result: {},
                inputs: [],
                state: null,
                usage: undefined
            });
        });

        it('builds record for NO_RESPONSE status', () => {
            const result = buildProfileRecord(
                'error-test.value',
                'NO_RESPONSE',
                {},
                [{id: 'input1', property: 'n_clicks'}],
                undefined
            );

            expect(result).to.eql({
                id: 'error-test.value',
                status: 'NO_RESPONSE',
                result: {},
                inputs: [{id: 'input1', property: 'n_clicks'}],
                state: undefined,
                usage: undefined
            });
        });

        it('builds record for CLIENTSIDE_ERROR status', () => {
            const result = buildProfileRecord(
                'clientside.value',
                'CLIENTSIDE_ERROR',
                {},
                [],
                [],
                createClientsideProfileResources(50)
            );

            expect(result.status).to.equal('CLIENTSIDE_ERROR');
            expect(result.usage).to.eql({
                __dash_server: 50,
                __dash_client: 50,
                __dash_upload: 0,
                __dash_download: 0
            });
        });
    });

    describe('create*ProfileResources', () => {
        it('createClientsideProfileResources sets server = client', () => {
            const result = createClientsideProfileResources(123);
            expect(result).to.eql({
                __dash_server: 123,
                __dash_client: 123,
                __dash_upload: 0,
                __dash_download: 0
            });
        });

        it('createNoResponseProfileResources returns zeros', () => {
            const result = createNoResponseProfileResources();
            expect(result).to.eql({
                __dash_server: 0,
                __dash_client: 0,
                __dash_upload: 0,
                __dash_download: 0
            });
        });
    });

    describe('status helpers', () => {
        describe('isSuccessStatus', () => {
            it('returns true for STATUS.OK (200)', () => {
                expect(isSuccessStatus(STATUS.OK)).to.be.true;
            });

            it('returns false for other statuses', () => {
                expect(isSuccessStatus(STATUS.PREVENT_UPDATE)).to.be.false;
                expect(isSuccessStatus('NO_RESPONSE')).to.be.false;
                expect(isSuccessStatus('CLIENTSIDE_ERROR')).to.be.false;
            });
        });

        describe('isPreventUpdateStatus', () => {
            it('returns true for STATUS.PREVENT_UPDATE (204)', () => {
                expect(isPreventUpdateStatus(STATUS.PREVENT_UPDATE)).to.be.true;
            });

            it('returns false for other statuses', () => {
                expect(isPreventUpdateStatus(STATUS.OK)).to.be.false;
                expect(isPreventUpdateStatus('NO_RESPONSE')).to.be.false;
            });
        });

        describe('isErrorStatus', () => {
            it('returns false for success statuses', () => {
                expect(isErrorStatus(STATUS.OK)).to.be.false;
                expect(isErrorStatus(STATUS.PREVENT_UPDATE)).to.be.false;
            });

            it('returns true for error statuses', () => {
                expect(isErrorStatus('NO_RESPONSE')).to.be.true;
                expect(isErrorStatus('CLIENTSIDE_ERROR')).to.be.true;
                expect(isErrorStatus(400)).to.be.true;
                expect(isErrorStatus(500)).to.be.true;
            });
        });
    });
});
