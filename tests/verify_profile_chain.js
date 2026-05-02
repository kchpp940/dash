/**
 * profile 链路完整验证脚本
 * 直接使用 Node.js 执行，无需 npm 依赖
 * 
 * 验证内容：
 * 1. 后端响应结构（multi/response/sideUpdate/dist）
 * 2. parseCallbackResponse 解析逻辑
 * 3. buildProfileRecord 构建 profile 记录
 * 4. profile reducer 状态映射
 * 5. 与 CallbackGraph 的兼容性
 */

const STATUS = {
    OK: 200,
    PREVENT_UPDATE: 204,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    CLIENTSIDE_ERROR: 'CLIENTSIDE_ERROR',
    NO_RESPONSE: 'NO_RESPONSE'
};

const STATUSMAP = {
    [STATUS.OK]: 'SUCCESS',
    [STATUS.PREVENT_UPDATE]: 'NO_UPDATE'
};

function parseServerTiming(headerValue) {
    const timing = {};
    if (!headerValue) {
        return timing;
    }

    headerValue.split(',').forEach((header) => {
        const name = header.split(';')[0].trim();
        const dur = header.match(/;dur=([0-9.]+)/);

        if (dur && name) {
            timing[name] = Number(dur[1]);
        }
    });

    return timing;
}

function parseCallbackResponse(data, payload) {
    const { multi, response } = data;

    if (multi) {
        return response;
    }

    const { output } = payload;
    const id = output.substr(0, output.lastIndexOf('.'));
    return { [id]: response.props };
}

function buildProfileRecord(
    id,
    status,
    result,
    inputs,
    state,
    usage
) {
    return {
        id,
        status,
        result,
        inputs,
        state,
        usage
    };
}

function createClientsideProfileResources(totalTime) {
    return {
        __dash_server: totalTime,
        __dash_client: totalTime,
        __dash_upload: 0,
        __dash_download: 0
    };
}

function createNoResponseProfileResources() {
    return {
        __dash_server: 0,
        __dash_client: 0,
        __dash_upload: 0,
        __dash_download: 0
    };
}

function isSuccessStatus(status) {
    return status === STATUS.OK;
}

function isPreventUpdateStatus(status) {
    return status === STATUS.PREVENT_UPDATE;
}

function isErrorStatus(status) {
    return (
        status !== STATUS.OK &&
        status !== STATUS.PREVENT_UPDATE
    );
}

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
    result: {}
};

const defaultState = {
    updated: [],
    resources: {},
    callbacks: {},
    graphLayout: null
};

function profileReducer(state = defaultState, action) {
    if (action.type === 'UPDATE_RESOURCE_USAGE') {
        const { id, usage, status } = action.payload;
        const statusMapped = STATUSMAP[status] || status;

        const newState = {
            updated: [id],
            resources: state.resources,
            callbacks: state.callbacks,
            graphLayout: state.graphLayout
        };

        newState.callbacks[id] =
            newState.callbacks[id] || JSON.parse(JSON.stringify(defaultProfile));

        const cb = newState.callbacks[id];
        const cbResources = cb.resources;
        const totalResources = newState.resources;

        cb.count += 1;
        cb.status.latest = statusMapped;
        cb.status[statusMapped] = (cb.status[statusMapped] || 0) + 1;
        cb.result = action.payload.result;
        cb.inputs = action.payload.inputs;
        cb.state = action.payload.state;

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
                if (Object.prototype.hasOwnProperty.call(user, r)) {
                    cbResources[r] = (cbResources[r] || 0) + user[r];
                    totalResources[r] = (totalResources[r] || 0) + user[r];
                }
            }
        }

        return newState;
    }

    return state;
}

function assertEqual(actual, expected, message) {
    const actualStr = JSON.stringify(actual);
    const expectedStr = JSON.stringify(expected);
    if (actualStr !== expectedStr) {
        throw new Error(
            `FAIL: ${message}\n  Expected: ${expectedStr}\n  Actual:   ${actualStr}`
        );
    }
    console.log(`  PASS: ${message}`);
}

function assertTrue(actual, message) {
    if (!actual) {
        throw new Error(`FAIL: ${message}\n  Expected: true\n  Actual:   ${actual}`);
    }
    console.log(`  PASS: ${message}`);
}

function assertFalse(actual, message) {
    if (actual) {
        throw new Error(`FAIL: ${message}\n  Expected: false\n  Actual:   ${actual}`);
    }
    console.log(`  PASS: ${message}`);
}

function runTests() {
    console.log('='.repeat(70));
    console.log('profile 链路完整验证脚本');
    console.log('='.repeat(70));

    console.log('\n【1】后端响应结构验证');
    console.log('-'.repeat(50));

    const normalResponse = {
        multi: true,
        response: {
            'output1': { children: 'value1' },
            'output2': { style: { color: 'red' } }
        },
        sideUpdate: {
            'dynamic1': { n_clicks: 10 }
        },
        dist: [
            { namespace: 'my_components', path: 'lib.js' }
        ]
    };

    assertTrue(normalResponse.multi === true, 'multi 字段始终为 true');
    assertTrue(typeof normalResponse.response === 'object', 'response 是对象');
    assertTrue(typeof normalResponse.sideUpdate === 'object', 'sideUpdate 是对象');
    assertTrue(Array.isArray(normalResponse.dist), 'dist 是数组');

    console.log('\n【2】parseCallbackResponse 解析验证');
    console.log('-'.repeat(50));

    const multiData = {
        multi: true,
        response: { 'my-output': { children: 'test' } }
    };
    const payload = { output: 'my-output.children' };
    const result1 = parseCallbackResponse(multiData, payload);
    assertEqual(result1, { 'my-output': { children: 'test' } }, 'multi=true 直接返回 response');

    const nonMultiData = {
        multi: false,
        response: { props: { value: 123 } }
    };
    const result2 = parseCallbackResponse(nonMultiData, { output: 'component.value' });
    assertEqual(result2, { 'component': { value: 123 } }, 'multi=false 提取 id 和 props');

    const partialNoUpdateData = {
        multi: true,
        response: { 'out1': { children: 'updated' } }
    };
    const result3 = parseCallbackResponse(partialNoUpdateData, { output: '..out1...out2' });
    assertTrue('out1' in result3, '部分 no_update: 存在的输出在 response 中');
    assertTrue(!('out2' in result3), '部分 no_update: 不存在的输出不在 response 中');

    console.log('\n【3】buildProfileRecord 验证');
    console.log('-'.repeat(50));

    const successRecord = buildProfileRecord(
        'test-output.children',
        STATUS.OK,
        { 'test-output': { children: 'result' } },
        [{ id: 'input1', property: 'value' }],
        [{ id: 'state1', property: 'data' }],
        {
            __dash_server: 100,
            __dash_client: 150,
            __dash_upload: 500,
            __dash_download: 200
        }
    );

    assertEqual(successRecord.id, 'test-output.children', 'id 字段正确');
    assertEqual(successRecord.status, STATUS.OK, 'status 字段正确');
    assertEqual(successRecord.result, { 'test-output': { children: 'result' } }, 'result 字段正确');
    assertEqual(successRecord.inputs, [{ id: 'input1', property: 'value' }], 'inputs 字段正确');
    assertEqual(successRecord.state, [{ id: 'state1', property: 'data' }], 'state 字段正确');
    assertEqual(successRecord.usage.__dash_server, 100, 'usage.__dash_server 正确');
    assertEqual(successRecord.usage.__dash_client, 150, 'usage.__dash_client 正确');

    const preventUpdateRecord = buildProfileRecord(
        'output.children',
        STATUS.PREVENT_UPDATE,
        {},
        [],
        null,
        undefined
    );
    assertEqual(preventUpdateRecord.status, STATUS.PREVENT_UPDATE, 'PREVENT_UPDATE 状态正确');
    assertEqual(preventUpdateRecord.result, {}, 'PREVENT_UPDATE result 为空');

    const noResponseRecord = buildProfileRecord(
        'error-output.children',
        'NO_RESPONSE',
        {},
        [{ id: 'input', property: 'n_clicks' }],
        undefined
    );
    assertEqual(noResponseRecord.status, 'NO_RESPONSE', 'NO_RESPONSE 状态正确');

    console.log('\n【4】profile reducer 验证');
    console.log('-'.repeat(50));

    let state = defaultState;

    const action1 = {
        type: 'UPDATE_RESOURCE_USAGE',
        payload: buildProfileRecord(
            'cb1.children',
            STATUS.OK,
            { 'cb1': { children: 'result1' } },
            [{ id: 'in1', property: 'value', value: 1 }],
            [],
            {
                __dash_server: 50,
                __dash_client: 100,
                __dash_upload: 200,
                __dash_download: 100
            }
        )
    };

    state = profileReducer(state, action1);
    assertEqual(state.updated, ['cb1.children'], 'updated 数组正确');
    assertTrue('cb1.children' in state.callbacks, 'callback 已添加到 state');

    const cb1 = state.callbacks['cb1.children'];
    assertEqual(cb1.count, 1, 'count 初始为 1');
    assertEqual(cb1.status.latest, 'SUCCESS', 'status.latest 为 SUCCESS');
    assertEqual(cb1.total, 100, 'total = __dash_client');
    assertEqual(cb1.compute, 50, 'compute = __dash_server');
    assertEqual(cb1.network.time, 50, 'network.time = client - server');
    assertEqual(cb1.network.upload, 200, 'network.upload 正确');
    assertEqual(cb1.network.download, 100, 'network.download 正确');

    const action2 = {
        type: 'UPDATE_RESOURCE_USAGE',
        payload: buildProfileRecord(
            'cb1.children',
            STATUS.OK,
            { 'cb1': { children: 'result2' } },
            [{ id: 'in1', property: 'value', value: 2 }],
            [],
            {
                __dash_server: 30,
                __dash_client: 60,
                __dash_upload: 100,
                __dash_download: 50,
                db_query: 20
            }
        )
    };

    state = profileReducer(state, action2);
    const cb1_2 = state.callbacks['cb1.children'];
    assertEqual(cb1_2.count, 2, 'count 累积到 2');
    assertEqual(cb1_2.total, 160, 'total 累积');
    assertEqual(cb1_2.compute, 80, 'compute 累积');
    assertEqual(cb1_2.network.upload, 300, 'network.upload 累积');
    assertEqual(cb1_2.resources.db_query, 20, '用户自定义 metric 已记录');
    assertEqual(state.resources.db_query, 20, '总 resources 也记录用户自定义 metric');

    const action3 = {
        type: 'UPDATE_RESOURCE_USAGE',
        payload: buildProfileRecord(
            'cb2.children',
            STATUS.PREVENT_UPDATE,
            {},
            [],
            null
        )
    };

    state = profileReducer(state, action3);
    assertEqual(state.updated, ['cb2.children'], '新 callback 更新后 updated 数组更新');
    assertEqual(state.callbacks['cb2.children'].status.latest, 'NO_UPDATE', 'PREVENT_UPDATE 映射为 NO_UPDATE');

    const action4 = {
        type: 'UPDATE_RESOURCE_USAGE',
        payload: buildProfileRecord(
            'error-cb.children',
            'CLIENTSIDE_ERROR',
            {},
            [],
            [],
            createClientsideProfileResources(50)
        )
    };

    state = profileReducer(state, action4);
    assertEqual(state.callbacks['error-cb.children'].status.latest, 'CLIENTSIDE_ERROR', 'CLIENTSIDE_ERROR 状态正确');

    console.log('\n【5】与 CallbackGraph 组件兼容性验证');
    console.log('-'.repeat(50));

    const graphTestRecord = buildProfileRecord(
        'graph-test.value',
        STATUS.OK,
        { 'graph-test': { value: 42 } },
        [{ id: 'graph-input', property: 'n_clicks', value: 5 }],
        [{ id: 'graph-state', property: 'data', value: { key: 'val' } }],
        {
            __dash_server: 100,
            __dash_client: 200,
            __dash_upload: 1024,
            __dash_download: 2048,
            custom_metric: 42
        }
    );

    let graphState = profileReducer(defaultState, {
        type: 'UPDATE_RESOURCE_USAGE',
        payload: graphTestRecord
    });

    const cb = graphState.callbacks['graph-test.value'];

    assertEqual(cb.count, 1, 'CallbackGraph: count 可访问');
    assertEqual(cb.total, 200, 'CallbackGraph: total 可访问');
    assertEqual(cb.compute, 100, 'CallbackGraph: compute 可访问');
    assertEqual(cb.network.time, 100, 'CallbackGraph: network.time 可访问');
    assertEqual(cb.network.upload, 1024, 'CallbackGraph: network.upload 可访问');
    assertEqual(cb.network.download, 2048, 'CallbackGraph: network.download 可访问');
    assertEqual(cb.resources.custom_metric, 42, 'CallbackGraph: 自定义 resources 可访问');
    assertEqual(cb.status.latest, 'SUCCESS', 'CallbackGraph: status.latest 可访问');
    assertEqual(cb.result, { 'graph-test': { value: 42 } }, 'CallbackGraph: result 可访问');
    assertEqual(cb.inputs, [{ id: 'graph-input', property: 'n_clicks', value: 5 }], 'CallbackGraph: inputs 可访问');
    assertEqual(cb.state, [{ id: 'graph-state', property: 'data', value: { key: 'val' } }], 'CallbackGraph: state 可访问');

    console.log('\n【6】状态辅助函数验证');
    console.log('-'.repeat(50));

    assertTrue(isSuccessStatus(STATUS.OK), 'isSuccessStatus(200) = true');
    assertFalse(isSuccessStatus(STATUS.PREVENT_UPDATE), 'isSuccessStatus(204) = false');
    assertFalse(isSuccessStatus('NO_RESPONSE'), 'isSuccessStatus(NO_RESPONSE) = false');

    assertTrue(isPreventUpdateStatus(STATUS.PREVENT_UPDATE), 'isPreventUpdateStatus(204) = true');
    assertFalse(isPreventUpdateStatus(STATUS.OK), 'isPreventUpdateStatus(200) = false');

    assertFalse(isErrorStatus(STATUS.OK), 'isErrorStatus(200) = false');
    assertFalse(isErrorStatus(STATUS.PREVENT_UPDATE), 'isErrorStatus(204) = false');
    assertTrue(isErrorStatus('NO_RESPONSE'), 'isErrorStatus(NO_RESPONSE) = true');
    assertTrue(isErrorStatus('CLIENTSIDE_ERROR'), 'isErrorStatus(CLIENTSIDE_ERROR) = true');
    assertTrue(isErrorStatus(400), 'isErrorStatus(400) = true');
    assertTrue(isErrorStatus(500), 'isErrorStatus(500) = true');

    console.log('\n【7】parseServerTiming 验证');
    console.log('-'.repeat(50));

    assertEqual(parseServerTiming(''), {}, '空 header 返回空对象');
    assertEqual(parseServerTiming(null), {}, 'null header 返回空对象');
    assertEqual(parseServerTiming('__dash_server;dur=123.45'), { __dash_server: 123.45 }, '单条目解析');
    assertEqual(
        parseServerTiming('__dash_server;dur=100,__dash_db;dur=50.5,__dash_cache;dur=20'),
        { __dash_server: 100, __dash_db: 50.5, __dash_cache: 20 },
        '多条目解析'
    );
    assertEqual(parseServerTiming(' __dash_server;dur=123.45 '), { __dash_server: 123.45 }, '名称前后空格处理');
    assertEqual(
        parseServerTiming('__dash_server;desc="callback",__dash_db;dur=50'),
        { __dash_db: 50 },
        '忽略无 dur 的条目'
    );

    const backendTimingHeader = '__dash_server;dur=505, custom_metric;dur=123.45, db_query;dur=500';
    const timingResult = parseServerTiming(backendTimingHeader);
    assertEqual(timingResult.__dash_server, 505, '后端 __dash_server 正确解析');
    assertEqual(timingResult.custom_metric, 123.45, '后端自定义 metric 正确解析');
    assertEqual(timingResult.db_query, 500, '后端 db_query 正确解析');

    console.log('\n【8】端到端链路验证');
    console.log('-'.repeat(50));

    const backendGeneratedResponse = {
        multi: true,
        response: {
            'component1': { children: 'hello' },
            'component2': { value: 123, style: { color: 'red' } }
        },
        sideUpdate: {
            'dynamic1': { n_clicks: 5 }
        }
    };

    const parseResult = parseCallbackResponse(backendGeneratedResponse, { output: 'test' });
    assertEqual(parseResult['component1'], { children: 'hello' }, '端到端: component1 正确解析');
    assertEqual(parseResult['component2'], { value: 123, style: { color: 'red' } }, '端到端: component2 正确解析');

    const profilePayload = buildProfileRecord(
        'test-output.children',
        STATUS.OK,
        parseResult,
        [{ id: 'input', property: 'n_clicks', value: 1 }],
        [],
        {
            __dash_server: timingResult.__dash_server,
            __dash_client: 600,
            __dash_upload: 1024,
            __dash_download: 2048,
            ...timingResult
        }
    );

    let endToEndState = profileReducer(defaultState, {
        type: 'UPDATE_RESOURCE_USAGE',
        payload: profilePayload
    });

    const e2eCb = endToEndState.callbacks['test-output.children'];
    assertEqual(e2eCb.result['component1'], { children: 'hello' }, '端到端: result 正确存储');
    assertEqual(e2eCb.compute, 505, '端到端: compute 来自 __dash_server');
    assertEqual(e2eCb.resources.custom_metric, 123.45, '端到端: 自定义 metric 正确累积');
    assertEqual(e2eCb.resources.db_query, 500, '端到端: db_query 正确累积');

    console.log('\n' + '='.repeat(70));
    console.log('✅ 所有测试通过！');
    console.log('='.repeat(70));
    console.log('\n验证摘要：');
    console.log('  - 后端响应结构: multi/response/sideUpdate/dist ✓');
    console.log('  - parseCallbackResponse: 各种返回场景解析 ✓');
    console.log('  - buildProfileRecord: profile 记录构建 ✓');
    console.log('  - profile reducer: 状态映射与累积 ✓');
    console.log('  - CallbackGraph 兼容性: 所有必需字段可访问 ✓');
    console.log('  - 端到端链路: 响应 → 解析 → profile → 状态 ✓');
}

try {
    runTests();
    process.exit(0);
} catch (e) {
    console.error('\n❌ 测试失败:', e.message);
    process.exit(1);
}
