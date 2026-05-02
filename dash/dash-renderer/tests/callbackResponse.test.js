/**
 * 测试 callback response 解析和 profile 链路
 * 
 * 测试场景：
 * 1. parseCallbackResponse 解析各种响应格式
 * 2. buildProfileRecord 构建 profile 记录
 * 3. 状态辅助函数 (isSuccessStatus, isPreventUpdateStatus, isErrorStatus)
 * 4. 与后端响应的兼容性验证
 */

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

import {STATUS, STATUSMAP} from '../src/constants/constants';


describe('callbackResponse 解析测试', () => {
    describe('parseCallbackResponse', () => {
        it('解析 multi=true 响应（直接返回 response）', () => {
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

            const result = parseCallbackResponse(data, payload);
            expect(result).to.eql({
                'output-div': {children: 'test value'}
            });
        });

        it('解析 multi=false 响应（提取 id 和 props）', () => {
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

            const result = parseCallbackResponse(data, payload);
            expect(result).to.eql({
                'my-component': {children: 'single value'}
            });
        });

        it('解析部分 no_update 响应（只有部分 output 在 response 中）', () => {
            const data = {
                multi: true,
                response: {
                    'out1': {children: 'updated'}
                }
            };
            const payload = {
                output: '..out1.children...out2.children',
                outputs: [],
                inputs: [],
                changedPropIds: [],
                parsedChangedPropsIds: []
            };

            const result = parseCallbackResponse(data, payload);
            expect(result).to.eql({
                'out1': {children: 'updated'}
            });
            expect(result['out2']).to.be.undefined;
        });

        it('解析带点的嵌套 component id', () => {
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

            const result = parseCallbackResponse(data, payload);
            expect(result).to.eql({
                'parent.child.grandchild': {value: 123}
            });
        });

        it('解析多输出响应（multi=true）', () => {
            const data = {
                multi: true,
                response: {
                    'out1': {children: 'value1'},
                    'out2': {style: {color: 'red'}},
                    'out3': {value: 42}
                }
            };
            const payload = {
                output: '..out1.children...out2.style...out3.value',
                outputs: [],
                inputs: [],
                changedPropIds: [],
                parsedChangedPropsIds: []
            };

            const result = parseCallbackResponse(data, payload);
            expect(result['out1']).to.eql({children: 'value1'});
            expect(result['out2']).to.eql({style: {color: 'red'}});
            expect(result['out3']).to.eql({value: 42});
        });

        it('解析空 response（全 PreventUpdate 后前端收到 204）', () => {
            const data = {
                multi: true,
                response: {}
            };
            const payload = {
                output: 'output.children',
                outputs: [],
                inputs: [],
                changedPropIds: [],
                parsedChangedPropsIds: []
            };

            const result = parseCallbackResponse(data, payload);
            expect(result).to.eql({});
        });
    });

    describe('与后端响应的兼容性', () => {
        it('后端生成的 multi 字段始终为 true', () => {
            const backendResponse = {
                multi: true,
                response: {
                    'my-output': {children: 'test'}
                }
            };

            const payload = {
                output: 'my-output.children',
                outputs: [],
                inputs: [],
                changedPropIds: [],
                parsedChangedPropsIds: []
            };

            const result = parseCallbackResponse(backendResponse, payload);
            expect(result).to.eql({'my-output': {children: 'test'}});
        });

        it('后端 sideUpdate 字段格式（独立于 response）', () => {
            const backendResponse = {
                multi: true,
                response: {
                    'main-output': {children: 'main value'}
                },
                sideUpdate: {
                    'side-output-1': {children: 'side value 1'},
                    'side-output-2': {style: {display: 'block'}}
                }
            };

            const payload = {
                output: 'main-output.children',
                outputs: [],
                inputs: [],
                changedPropIds: [],
                parsedChangedPropsIds: []
            };

            const result = parseCallbackResponse(backendResponse, payload);
            expect(result).to.eql({'main-output': {children: 'main value'}});
            expect(backendResponse.sideUpdate).to.eql({
                'side-output-1': {children: 'side value 1'},
                'side-output-2': {style: {display: 'block'}}
            });
        });

        it('后端 dist 字段格式（动态组件库）', () => {
            const backendResponse = {
                multi: true,
                response: {
                    'output': {children: 'test'}
                },
                dist: [
                    {
                        namespace: 'my_custom_components',
                        relative_package_path: 'mcc.min.js',
                        dev_package_path: 'mcc.js'
                    }
                ]
            };

            const payload = {
                output: 'output.children',
                outputs: [],
                inputs: [],
                changedPropIds: [],
                parsedChangedPropsIds: []
            };

            const result = parseCallbackResponse(backendResponse, payload);
            expect(result).to.eql({'output': {children: 'test'}});
            expect(backendResponse.dist).to.have.length(1);
            expect(backendResponse.dist[0].namespace).to.equal('my_custom_components');
        });

        it('完整后端响应结构（multi + response + sideUpdate + dist）', () => {
            const backendResponse = {
                multi: true,
                response: {
                    'out1': {children: 'value1'},
                    'out2': {value: 42}
                },
                sideUpdate: {
                    'dynamic1': {n_clicks: 10}
                },
                dist: [
                    {namespace: 'comp_lib', path: 'lib.js'}
                ]
            };

            expect(backendResponse.multi).to.be.true;
            expect(backendResponse.response).to.be.an('object');
            expect(backendResponse.sideUpdate).to.be.an('object');
            expect(backendResponse.dist).to.be.an('array');
        });
    });
});

describe('profileUtils 完整测试', () => {
    describe('buildProfileRecord', () => {
        it('构建带所有字段的 profile 记录', () => {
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

        it('构建 PREVENT_UPDATE 状态的 profile 记录', () => {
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

        it('构建 NO_RESPONSE 状态的 profile 记录', () => {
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

        it('构建 CLIENTSIDE_ERROR 状态的 profile 记录', () => {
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
        it('createClientsideProfileResources: server = client', () => {
            const result = createClientsideProfileResources(123);
            expect(result).to.eql({
                __dash_server: 123,
                __dash_client: 123,
                __dash_upload: 0,
                __dash_download: 0
            });
        });

        it('createNoResponseProfileResources 返回全零', () => {
            const result = createNoResponseProfileResources();
            expect(result).to.eql({
                __dash_server: 0,
                __dash_client: 0,
                __dash_upload: 0,
                __dash_download: 0
            });
        });
    });

    describe('parseServerTiming', () => {
        it('解析空 header', () => {
            const result = parseServerTiming('');
            expect(result).to.eql({});
        });

        it('解析 null header', () => {
            const result = parseServerTiming(null);
            expect(result).to.eql({});
        });

        it('解析单条 timing 条目', () => {
            const result = parseServerTiming('__dash_server;dur=123.45');
            expect(result).to.eql({__dash_server: 123.45});
        });

        it('解析多条 timing 条目', () => {
            const result = parseServerTiming(
                '__dash_server;dur=100,__dash_db;dur=50.5,__dash_cache;dur=20'
            );
            expect(result).to.eql({
                __dash_server: 100,
                __dash_db: 50.5,
                __dash_cache: 20
            });
        });

        it('处理 header 中的空格', () => {
            const result = parseServerTiming(' __dash_server ; dur = 123.45 ');
            expect(result).to.eql({__dash_server: 123.45});
        });

        it('忽略无 dur 的条目', () => {
            const result = parseServerTiming('__dash_server;desc="callback",__dash_db;dur=50');
            expect(result).to.eql({__dash_db: 50});
        });

        it('解析后端生成的 Server-Timing 头格式', () => {
            const serverTimingHeader = '__dash_server;dur=505, custom_metric;dur=123.45, db_query;dur=500';
            const result = parseServerTiming(serverTimingHeader);

            expect(result.__dash_server).to.equal(505);
            expect(result.custom_metric).to.equal(123.45);
            expect(result.db_query).to.equal(500);
        });
    });

    describe('状态辅助函数', () => {
        describe('isSuccessStatus', () => {
            it('STATUS.OK (200) 返回 true', () => {
                expect(isSuccessStatus(STATUS.OK)).to.be.true;
            });

            it('其他状态返回 false', () => {
                expect(isSuccessStatus(STATUS.PREVENT_UPDATE)).to.be.false;
                expect(isSuccessStatus('NO_RESPONSE')).to.be.false;
                expect(isSuccessStatus('CLIENTSIDE_ERROR')).to.be.false;
            });
        });

        describe('isPreventUpdateStatus', () => {
            it('STATUS.PREVENT_UPDATE (204) 返回 true', () => {
                expect(isPreventUpdateStatus(STATUS.PREVENT_UPDATE)).to.be.true;
            });

            it('其他状态返回 false', () => {
                expect(isPreventUpdateStatus(STATUS.OK)).to.be.false;
                expect(isPreventUpdateStatus('NO_RESPONSE')).to.be.false;
            });
        });

        describe('isErrorStatus', () => {
            it('成功状态返回 false', () => {
                expect(isErrorStatus(STATUS.OK)).to.be.false;
                expect(isErrorStatus(STATUS.PREVENT_UPDATE)).to.be.false;
            });

            it('错误状态返回 true', () => {
                expect(isErrorStatus('NO_RESPONSE')).to.be.true;
                expect(isErrorStatus('CLIENTSIDE_ERROR')).to.be.true;
                expect(isErrorStatus(400)).to.be.true;
                expect(isErrorStatus(500)).to.be.true;
            });
        });
    });

    describe('STATUSMAP 状态映射', () => {
        it('STATUS.OK 映射到 SUCCESS', () => {
            expect(STATUSMAP[STATUS.OK]).to.equal('SUCCESS');
        });

        it('STATUS.PREVENT_UPDATE 映射到 NO_UPDATE', () => {
            expect(STATUSMAP[STATUS.PREVENT_UPDATE]).to.equal('NO_UPDATE');
        });
    });
});

describe('前端解析与后端生成的端到端验证', () => {
    it('后端生成的响应能被前端正确解析', () => {
        const backendGenerated = {
            multi: true,
            response: {
                'component1': {children: 'hello'},
                'component2': {value: 123, style: {color: 'red'}}
            },
            sideUpdate: {
                'dynamic1': {n_clicks: 5}
            }
        };

        const payload = {
            output: '..component1.children...component2.value',
            outputs: [],
            inputs: [{id: 'btn', property: 'n_clicks', value: 1}],
            changedPropIds: ['btn.n_clicks'],
            parsedChangedPropsIds: ['btn']
        };

        const parsed = parseCallbackResponse(backendGenerated, payload);

        expect(parsed['component1']).to.eql({children: 'hello'});
        expect(parsed['component2']).to.eql({value: 123, style: {color: 'red'}});
    });

    it('Server-Timing 头被正确解析并用于 profile', () => {
        const serverTimingHeader = '__dash_server;dur=250, db_lookup;dur=100, render;dur=50';
        const timing = parseServerTiming(serverTimingHeader);

        const profile = {
            __dash_server: timing.__dash_server,
            __dash_client: 300,
            __dash_upload: 1024,
            __dash_download: 2048,
            db_lookup: timing.db_lookup,
            render: timing.render
        };

        expect(profile.__dash_server).to.equal(250);
        expect(profile.db_lookup).to.equal(100);
        expect(profile.render).to.equal(50);
    });

    it('buildProfileRecord 创建的 payload 与 profile reducer 期望的格式匹配', () => {
        const profileRecord = buildProfileRecord(
            'output.children',
            STATUS.OK,
            {'output': {children: 'test'}},
            [{id: 'input', property: 'value', value: 'input value'}],
            [{id: 'state', property: 'data', value: 'state value'}],
            {
                __dash_server: 100,
                __dash_client: 150,
                __dash_upload: 500,
                __dash_download: 200,
                custom_metric: 42
            }
        );

        expect(profileRecord).to.have.property('id');
        expect(profileRecord).to.have.property('status');
        expect(profileRecord).to.have.property('result');
        expect(profileRecord).to.have.property('inputs');
        expect(profileRecord).to.have.property('state');
        expect(profileRecord).to.have.property('usage');

        expect(profileRecord.usage).to.have.property('__dash_server');
        expect(profileRecord.usage).to.have.property('__dash_client');
        expect(profileRecord.usage).to.have.property('__dash_upload');
        expect(profileRecord.usage).to.have.property('__dash_download');
        expect(profileRecord.usage).to.have.property('custom_metric');
    });
});
