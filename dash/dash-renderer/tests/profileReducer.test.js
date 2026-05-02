/**
 * 测试 profile reducer 状态映射
 * 
 * 测试场景：
 * 1. UPDATE_RESOURCE_USAGE action 处理
 * 2. profile 状态结构验证
 * 3. 与 CallbackGraph 组件的兼容性
 */

import {expect} from 'chai';
import {describe, it} from 'mocha';

import profile from '../src/reducers/profile';
import {STATUS, STATUSMAP} from '../src/constants/constants';
import {buildProfileRecord, createClientsideProfileResources} from '../src/utils/profileUtils';


describe('profile reducer 测试', () => {
    const defaultState = {
        updated: [],
        resources: {},
        callbacks: {},
        graphLayout: null
    };

    describe('初始状态', () => {
        it('应该返回正确的默认状态', () => {
            const result = profile(undefined, {});
            expect(result).to.eql(defaultState);
        });

        it('默认状态应该包含所有必需字段', () => {
            const result = profile(undefined, {});
            expect(result).to.have.property('updated');
            expect(result).to.have.property('resources');
            expect(result).to.have.property('callbacks');
            expect(result).to.have.property('graphLayout');
        });
    });

    describe('UPDATE_RESOURCE_USAGE action 处理', () => {
        it('应该处理成功的 callback 记录', () => {
            const profileRecord = buildProfileRecord(
                'output.children',
                STATUS.OK,
                {'output': {children: 'test'}},
                [{id: 'input', property: 'value'}],
                [{id: 'state', property: 'data'}],
                {
                    __dash_server: 100,
                    __dash_client: 150,
                    __dash_upload: 500,
                    __dash_download: 200
                }
            );

            const action = {
                type: 'UPDATE_RESOURCE_USAGE',
                payload: profileRecord
            };

            const result = profile(defaultState, action);

            expect(result.updated).to.eql(['output.children']);
            expect(result.callbacks['output.children']).to.exist;

            const cb = result.callbacks['output.children'];
            expect(cb.count).to.equal(1);
            expect(cb.status.latest).to.equal('SUCCESS');
            expect(cb.result).to.eql({'output': {children: 'test'}});
            expect(cb.inputs).to.eql([{id: 'input', property: 'value'}]);
            expect(cb.state).to.eql([{id: 'state', property: 'data'}]);

            expect(cb.total).to.equal(150);
            expect(cb.compute).to.equal(100);
            expect(cb.network.time).to.equal(50);
            expect(cb.network.upload).to.equal(500);
            expect(cb.network.download).to.equal(200);
        });

        it('应该处理 PREVENT_UPDATE 状态', () => {
            const profileRecord = buildProfileRecord(
                'output.children',
                STATUS.PREVENT_UPDATE,
                {},
                [],
                null,
                undefined
            );

            const action = {
                type: 'UPDATE_RESOURCE_USAGE',
                payload: profileRecord
            };

            const result = profile(defaultState, action);

            expect(result.updated).to.eql(['output.children']);
            expect(result.callbacks['output.children'].status.latest).to.equal('NO_UPDATE');
        });

        it('应该处理 CLIENTSIDE_ERROR 状态', () => {
            const profileRecord = buildProfileRecord(
                'clientside-output.children',
                'CLIENTSIDE_ERROR',
                {},
                [],
                [],
                createClientsideProfileResources(50)
            );

            const action = {
                type: 'UPDATE_RESOURCE_USAGE',
                payload: profileRecord
            };

            const result = profile(defaultState, action);

            expect(result.updated).to.eql(['clientside-output.children']);
            expect(result.callbacks['clientside-output.children'].status.latest).to.equal('CLIENTSIDE_ERROR');
        });

        it('应该处理 NO_RESPONSE 状态', () => {
            const profileRecord = buildProfileRecord(
                'error-output.children',
                'NO_RESPONSE',
                {},
                [{id: 'input', property: 'n_clicks'}],
                undefined
            );

            const action = {
                type: 'UPDATE_RESOURCE_USAGE',
                payload: profileRecord
            };

            const result = profile(defaultState, action);

            expect(result.callbacks['error-output.children'].status.latest).to.equal('NO_RESPONSE');
        });

        it('应该累积多个 callback 调用的统计', () => {
            let state = defaultState;

            for (let i = 1; i <= 3; i++) {
                const profileRecord = buildProfileRecord(
                    'output.children',
                    STATUS.OK,
                    {'output': {children: `call ${i}`}},
                    [{id: 'input', property: 'value', value: i}],
                    [],
                    {
                        __dash_server: 50 * i,
                        __dash_client: 100 * i,
                        __dash_upload: 200,
                        __dash_download: 100
                    }
                );

                state = profile(state, {
                    type: 'UPDATE_RESOURCE_USAGE',
                    payload: profileRecord
                });
            }

            const cb = state.callbacks['output.children'];
            expect(cb.count).to.equal(3);
            expect(cb.total).to.equal(100 + 200 + 300);
            expect(cb.compute).to.equal(50 + 100 + 150);
            expect(cb.network.upload).to.equal(600);
            expect(cb.network.download).to.equal(300);
            expect(cb.status['SUCCESS']).to.equal(3);
        });

        it('应该处理用户自定义的 timing metric', () => {
            const profileRecord = buildProfileRecord(
                'output.children',
                STATUS.OK,
                {'output': {children: 'test'}},
                [],
                [],
                {
                    __dash_server: 100,
                    __dash_client: 150,
                    __dash_upload: 500,
                    __dash_download: 200,
                    db_query: 50,
                    cache_lookup: 10,
                    render_time: 25
                }
            );

            const action = {
                type: 'UPDATE_RESOURCE_USAGE',
                payload: profileRecord
            };

            const result = profile(defaultState, action);
            const cb = result.callbacks['output.children'];

            expect(cb.resources.db_query).to.equal(50);
            expect(cb.resources.cache_lookup).to.equal(10);
            expect(cb.resources.render_time).to.equal(25);
            expect(result.resources.db_query).to.equal(50);
            expect(result.resources.cache_lookup).to.equal(10);
            expect(result.resources.render_time).to.equal(25);
        });

        it('应该累积用户自定义 metric', () => {
            let state = defaultState;

            for (let i = 1; i <= 2; i++) {
                const profileRecord = buildProfileRecord(
                    'output.children',
                    STATUS.OK,
                    {'output': {children: 'test'}},
                    [],
                    [],
                    {
                        __dash_server: 100,
                        __dash_client: 150,
                        __dash_upload: 500,
                        __dash_download: 200,
                        db_query: 50 * i
                    }
                );

                state = profile(state, {
                    type: 'UPDATE_RESOURCE_USAGE',
                    payload: profileRecord
                });
            }

            expect(state.callbacks['output.children'].resources.db_query).to.equal(150);
            expect(state.resources.db_query).to.equal(150);
        });
    });

    describe('与 CallbackGraph 组件的兼容性', () => {
        it('callback profile 应该包含 CallbackGraph 期望的所有字段', () => {
            const profileRecord = buildProfileRecord(
                'test-output.children',
                STATUS.OK,
                {'test-output': {children: 'result value'}},
                [{id: 'input1', property: 'value', value: 123}],
                [{id: 'state1', property: 'data', value: {'key': 'val'}}],
                {
                    __dash_server: 100,
                    __dash_client: 200,
                    __dash_upload: 1024,
                    __dash_download: 2048,
                    custom_metric: 42
                }
            );

            const state = profile(defaultState, {
                type: 'UPDATE_RESOURCE_USAGE',
                payload: profileRecord
            });

            const cb = state.callbacks['test-output.children'];

            expect(cb.count).to.equal(1);
            expect(cb.total).to.equal(200);
            expect(cb.compute).to.equal(100);
            expect(cb.network.time).to.equal(100);
            expect(cb.network.upload).to.equal(1024);
            expect(cb.network.download).to.equal(2048);
            expect(cb.resources.custom_metric).to.equal(42);
            expect(cb.status.latest).to.equal('SUCCESS');
            expect(cb.result).to.eql({'test-output': {children: 'result value'}});
            expect(cb.inputs).to.eql([{id: 'input1', property: 'value', value: 123}]);
            expect(cb.state).to.eql([{id: 'state1', property: 'data', value: {'key': 'val'}}]);
        });

        it('应该正确映射多种状态类型', () => {
            const testCases = [
                {status: STATUS.OK, expected: 'SUCCESS'},
                {status: STATUS.PREVENT_UPDATE, expected: 'NO_UPDATE'},
                {status: 'NO_RESPONSE', expected: 'NO_RESPONSE'},
                {status: 'CLIENTSIDE_ERROR', expected: 'CLIENTSIDE_ERROR'},
                {status: 400, expected: 400},
                {status: 500, expected: 500}
            ];

            testCases.forEach(({status, expected}) => {
                const profileRecord = buildProfileRecord(
                    'output.children',
                    status,
                    {},
                    [],
                    []
                );

                const state = profile(defaultState, {
                    type: 'UPDATE_RESOURCE_USAGE',
                    payload: profileRecord
                });

                const cb = state.callbacks['output.children'];
                expect(cb.status.latest).to.equal(expected);
            });
        });

        it('updated 数组应该只包含最近更新的 callback', () => {
            let state = defaultState;

            const record1 = buildProfileRecord('cb1.value', STATUS.OK, {'cb1': {value: 1}}, []);
            state = profile(state, {type: 'UPDATE_RESOURCE_USAGE', payload: record1});
            expect(state.updated).to.eql(['cb1.value']);

            const record2 = buildProfileRecord('cb2.value', STATUS.OK, {'cb2': {value: 2}}, []);
            state = profile(state, {type: 'UPDATE_RESOURCE_USAGE', payload: record2});
            expect(state.updated).to.eql(['cb2.value']);

            const record3 = buildProfileRecord('cb1.value', STATUS.OK, {'cb1': {value: 3}}, []);
            state = profile(state, {type: 'UPDATE_RESOURCE_USAGE', payload: record3});
            expect(state.updated).to.eql(['cb1.value']);
        });

        it('graphLayout 应该在 action 处理时保持不变', () => {
            const stateWithLayout = {
                ...defaultState,
                graphLayout: {
                    name: 'preset',
                    fit: false,
                    positions: {'node1': {x: 100, y: 100}},
                    zoom: 1,
                    pan: {x: 0, y: 0}
                }
            };

            const profileRecord = buildProfileRecord(
                'output.children',
                STATUS.OK,
                {'output': {children: 'test'}},
                []
            );

            const result = profile(stateWithLayout, {
                type: 'UPDATE_RESOURCE_USAGE',
                payload: profileRecord
            });

            expect(result.graphLayout).to.equal(stateWithLayout.graphLayout);
            expect(result.graphLayout.name).to.equal('preset');
            expect(result.graphLayout.positions).to.eql({'node1': {x: 100, y: 100}});
        });
    });

    describe('defaultProfile 结构验证', () => {
        it('callback profile 应该有正确的默认结构', () => {
            const profileRecord = buildProfileRecord(
                'new-callback.children',
                STATUS.OK,
                {},
                []
            );

            const state = profile(defaultState, {
                type: 'UPDATE_RESOURCE_USAGE',
                payload: profileRecord
            });

            const cb = state.callbacks['new-callback.children'];

            expect(cb.count).to.be.a('number');
            expect(cb.total).to.be.a('number');
            expect(cb.compute).to.be.a('number');
            expect(cb.network).to.be.an('object');
            expect(cb.network.time).to.be.a('number');
            expect(cb.network.upload).to.be.a('number');
            expect(cb.network.download).to.be.a('number');
            expect(cb.resources).to.be.an('object');
            expect(cb.status).to.be.an('object');
            expect(cb.status.latest).to.exist;
            expect(cb.result).to.exist;
        });

        it('应该正确计算 network.time = client - server', () => {
            const profileRecord = buildProfileRecord(
                'output.children',
                STATUS.OK,
                {},
                [],
                [],
                {
                    __dash_server: 100,
                    __dash_client: 250,
                    __dash_upload: 0,
                    __dash_download: 0
                }
            );

            const state = profile(defaultState, {
                type: 'UPDATE_RESOURCE_USAGE',
                payload: profileRecord
            });

            const cb = state.callbacks['output.children'];
            expect(cb.network.time).to.equal(150);
        });
    });
});
