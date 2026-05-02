/**
 * profileUtils 核心函数验证脚本
 * 直接使用 Node.js 执行，无需 npm 依赖
 * 验证：parseServerTiming、parseCallbackResponse、buildProfileRecord
 */

const STATUS = {
    OK: 200,
    PREVENT_UPDATE: 204,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    CLIENTSIDE_ERROR: 'CLIENTSIDE_ERROR',
    NO_RESPONSE: 'NO_RESPONSE'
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

function runTests() {
    console.log('='.repeat(60));
    console.log('profileUtils 核心函数验证');
    console.log('='.repeat(60));

    console.log('\n【1】parseServerTiming 测试');
    console.log('-'.repeat(40));

    assertEqual(
        parseServerTiming(''),
        {},
        '空 header 返回空对象'
    );

    assertEqual(
        parseServerTiming(null),
        {},
        'null header 返回空对象'
    );

    assertEqual(
        parseServerTiming('__dash_server;dur=123.45'),
        { __dash_server: 123.45 },
        '单条目解析'
    );

    assertEqual(
        parseServerTiming('__dash_server;dur=100,__dash_db;dur=50.5,__dash_cache;dur=20'),
        { __dash_server: 100, __dash_db: 50.5, __dash_cache: 20 },
        '多条目解析'
    );

    assertEqual(
        parseServerTiming(' __dash_server;dur=123.45 '),
        { __dash_server: 123.45 },
        'name 前后空格处理 (trim)'
    );

    assertEqual(
        parseServerTiming('__dash_server;desc="callback",__dash_db;dur=50'),
        { __dash_db: 50 },
        '忽略无 dur 的条目'
    );

    console.log('\n【2】parseCallbackResponse 测试');
    console.log('-'.repeat(40));

    assertEqual(
        parseCallbackResponse(
            { multi: true, response: { 'output-div': { children: 'test value' } } },
            { output: 'some-id.children' }
        ),
        { 'output-div': { children: 'test value' } },
        'multi=true 直接返回 response'
    );

    assertEqual(
        parseCallbackResponse(
            { multi: false, response: { props: { children: 'single value' } } },
            { output: 'my-component.children' }
        ),
        { 'my-component': { children: 'single value' } },
        'multi=false 提取 id 和 props'
    );

    assertEqual(
        parseCallbackResponse(
            { multi: true, response: { 'out1': { children: 'updated' } } },
            { output: 'out1.children' }
        ),
        { 'out1': { children: 'updated' } },
        '部分 no_update (只有部分 output)'
    );

    assertEqual(
        parseCallbackResponse(
            { multi: false, response: { props: { value: 123 } } },
            { output: 'parent.child.grandchild.value' }
        ),
        { 'parent.child.grandchild': { value: 123 } },
        '嵌套 component id 处理'
    );

    console.log('\n【3】buildProfileRecord 测试');
    console.log('-'.repeat(40));

    assertEqual(
        buildProfileRecord(
            'test-id.value',
            STATUS.OK,
            { 'my-id': { children: 'test' } },
            [{ id: 'in1', property: 'value' }],
            [{ id: 'state1', property: 'data' }],
            {
                __dash_server: 100,
                __dash_client: 150,
                __dash_upload: 500,
                __dash_download: 200
            }
        ),
        {
            id: 'test-id.value',
            status: STATUS.OK,
            result: { 'my-id': { children: 'test' } },
            inputs: [{ id: 'in1', property: 'value' }],
            state: [{ id: 'state1', property: 'data' }],
            usage: {
                __dash_server: 100,
                __dash_client: 150,
                __dash_upload: 500,
                __dash_download: 200
            }
        },
        '200 OK 完整字段'
    );

    assertEqual(
        buildProfileRecord(
            'my-output.children',
            STATUS.PREVENT_UPDATE,
            {},
            [],
            null,
            undefined
        ),
        {
            id: 'my-output.children',
            status: STATUS.PREVENT_UPDATE,
            result: {},
            inputs: [],
            state: null,
            usage: undefined
        },
        '204 PREVENT_UPDATE 状态'
    );

    assertEqual(
        buildProfileRecord(
            'error-test.value',
            'NO_RESPONSE',
            {},
            [{ id: 'input1', property: 'n_clicks' }],
            undefined
        ),
        {
            id: 'error-test.value',
            status: 'NO_RESPONSE',
            result: {},
            inputs: [{ id: 'input1', property: 'n_clicks' }],
            state: undefined,
            usage: undefined
        },
        'NO_RESPONSE 状态'
    );

    assertEqual(
        buildProfileRecord(
            'clientside.value',
            'CLIENTSIDE_ERROR',
            {},
            [],
            [],
            createClientsideProfileResources(50)
        ),
        {
            id: 'clientside.value',
            status: 'CLIENTSIDE_ERROR',
            result: {},
            inputs: [],
            state: [],
            usage: {
                __dash_server: 50,
                __dash_client: 50,
                __dash_upload: 0,
                __dash_download: 0
            }
        },
        'CLIENTSIDE_ERROR 状态 (clientside resources)'
    );

    console.log('\n【4】create*ProfileResources 测试');
    console.log('-'.repeat(40));

    assertEqual(
        createClientsideProfileResources(123),
        {
            __dash_server: 123,
            __dash_client: 123,
            __dash_upload: 0,
            __dash_download: 0
        },
        'createClientsideProfileResources: server = client'
    );

    assertEqual(
        createNoResponseProfileResources(),
        {
            __dash_server: 0,
            __dash_client: 0,
            __dash_upload: 0,
            __dash_download: 0
        },
        'createNoResponseProfileResources: 全零'
    );

    console.log('\n【5】状态辅助函数测试');
    console.log('-'.repeat(40));

    assertEqual(isSuccessStatus(STATUS.OK), true, 'isSuccessStatus(200) = true');
    assertEqual(isSuccessStatus(STATUS.PREVENT_UPDATE), false, 'isSuccessStatus(204) = false');
    assertEqual(isSuccessStatus('NO_RESPONSE'), false, 'isSuccessStatus(NO_RESPONSE) = false');

    assertEqual(isPreventUpdateStatus(STATUS.PREVENT_UPDATE), true, 'isPreventUpdateStatus(204) = true');
    assertEqual(isPreventUpdateStatus(STATUS.OK), false, 'isPreventUpdateStatus(200) = false');

    assertEqual(isErrorStatus(STATUS.OK), false, 'isErrorStatus(200) = false');
    assertEqual(isErrorStatus(STATUS.PREVENT_UPDATE), false, 'isErrorStatus(204) = false');
    assertEqual(isErrorStatus('NO_RESPONSE'), true, 'isErrorStatus(NO_RESPONSE) = true');
    assertEqual(isErrorStatus('CLIENTSIDE_ERROR'), true, 'isErrorStatus(CLIENTSIDE_ERROR) = true');
    assertEqual(isErrorStatus(400), true, 'isErrorStatus(400) = true');
    assertEqual(isErrorStatus(500), true, 'isErrorStatus(500) = true');

    console.log('\n' + '='.repeat(60));
    console.log('✅ 所有测试通过！');
    console.log('='.repeat(60));
}

try {
    runTests();
    process.exit(0);
} catch (e) {
    console.error('\n❌ 测试失败:', e.message);
    process.exit(1);
}
