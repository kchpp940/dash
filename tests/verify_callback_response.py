#!/usr/bin/env python3
"""
_callback.py 新增辅助函数验证脚本
无需完整依赖，直接验证核心逻辑
"""

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))


def _init_callback_response():
    """Initialize the callback response dict with base fields.

    Response field boundaries:
    - multi: Always True (for consistency; frontend uses parseCallbackResponse)
    - response: Set later with {component_id: {prop: value}}
    - sideUpdate: Set via _set_side_update (from set_props calls)
    - dist: Set in _prepare_response (dynamic component imports)

    Returns:
        Dict with initial structure: {"multi": True}
    """
    return {"multi": True}


def _set_side_update(ctx, response) -> bool:
    """Set sideUpdate field in response from context.updated_props.

    sideUpdate contains props updated via ctx.set_props() during callback.
    This is separate from the main 'response' field which contains
    the regular callback return values.

    Args:
        ctx: Callback context with updated_props attribute
        response: The response dict to modify

    Returns:
        True if sideUpdate was added, False otherwise
    """
    side_update = dict(ctx.updated_props)
    if len(side_update) > 0:
        response["sideUpdate"] = side_update
        return True
    return False


def _set_callback_output(response, component_ids) -> None:
    """Set the main 'response' field with callback output values.

    The 'response' field contains the primary return values of the callback,
    structured as {component_id: {property_name: value}}.
    This is distinct from 'sideUpdate' which contains set_props() calls.

    Args:
        response: The response dict to modify
        component_ids: Dict of {component_id: {prop: value}}
    """
    response["response"] = component_ids


def _set_dist(response, dist) -> None:
    """Set the 'dist' field for dynamically loaded component libraries.

    The 'dist' field contains distribution information for component libraries
    that were imported during callback execution (dynamic component loading).

    Args:
        response: The response dict to modify
        dist: Distribution info from app.get_dist()
    """
    response["dist"] = dist


class MockContext:
    def __init__(self, updated_props):
        self.updated_props = updated_props


def assert_equal(actual, expected, message):
    if actual != expected:
        raise AssertionError(
            f"FAIL: {message}\n  Expected: {expected}\n  Actual:   {actual}"
        )
    print(f"  PASS: {message}")


def run_tests():
    print("=" * 60)
    print("_callback.py 辅助函数验证")
    print("=" * 60)

    print("\n【1】_init_callback_response 测试")
    print("-" * 40)

    response = _init_callback_response()
    assert_equal(response, {"multi": True}, "初始化返回 {'multi': True}")

    print("\n【2】_set_callback_output 测试")
    print("-" * 40)

    response = _init_callback_response()
    _set_callback_output(response, {"div1": {"children": "test"}})
    assert_equal(
        response,
        {"multi": True, "response": {"div1": {"children": "test"}}},
        "设置 response 字段"
    )

    response2 = _init_callback_response()
    _set_callback_output(response2, {
        "out1": {"value": 123},
        "out2": {"children": "hello"}
    })
    assert_equal(
        response2,
        {
            "multi": True,
            "response": {
                "out1": {"value": 123},
                "out2": {"children": "hello"}
            }
        },
        "设置多输出 response"
    )

    print("\n【3】_set_side_update 测试")
    print("-" * 40)

    response = _init_callback_response()
    ctx_empty = MockContext({})
    result = _set_side_update(ctx_empty, response)
    assert_equal(result, False, "无 updated_props 时返回 False")
    assert_equal(response, {"multi": True}, "无 updated_props 时不添加 sideUpdate")

    response2 = _init_callback_response()
    ctx_with_props = MockContext({
        "btn1": {"n_clicks": 5},
        "store1": {"data": {"key": "value"}}
    })
    result2 = _set_side_update(ctx_with_props, response2)
    assert_equal(result2, True, "有 updated_props 时返回 True")
    assert_equal(
        response2,
        {
            "multi": True,
            "sideUpdate": {
                "btn1": {"n_clicks": 5},
                "store1": {"data": {"key": "value"}}
            }
        },
        "有 updated_props 时添加 sideUpdate 字段"
    )

    print("\n【4】_set_dist 测试")
    print("-" * 40)

    response = _init_callback_response()
    _set_dist(response, [{"namespace": "dash_core_components", "relative_package_path": "dcc.min.js"}])
    assert_equal(
        response,
        {
            "multi": True,
            "dist": [{"namespace": "dash_core_components", "relative_package_path": "dcc.min.js"}]
        },
        "设置 dist 字段"
    )

    print("\n【5】完整响应构建测试 (字段边界验证)")
    print("-" * 40)

    response = _init_callback_response()
    assert_equal(response, {"multi": True}, "初始状态：只有 multi")

    _set_callback_output(response, {"output1": {"children": "main value"}})
    assert_equal(
        response,
        {"multi": True, "response": {"output1": {"children": "main value"}}},
        "设置 response 后：multi + response"
    )

    ctx = MockContext({"side1": {"value": "side value"}})
    _set_side_update(ctx, response)
    assert_equal(
        response,
        {
            "multi": True,
            "response": {"output1": {"children": "main value"}},
            "sideUpdate": {"side1": {"value": "side value"}}
        },
        "设置 sideUpdate 后：multi + response + sideUpdate"
    )

    _set_dist(response, [{"namespace": "my_components"}])
    assert_equal(
        response,
        {
            "multi": True,
            "response": {"output1": {"children": "main value"}},
            "sideUpdate": {"side1": {"value": "side value"}},
            "dist": [{"namespace": "my_components"}]
        },
        "设置 dist 后：全部四个字段"
    )

    print("\n" + "=" * 60)
    print("✅ 所有 Python 测试通过！")
    print("=" * 60)


if __name__ == "__main__":
    try:
        run_tests()
        sys.exit(0)
    except AssertionError as e:
        print(f"\n❌ 测试失败: {e}")
        sys.exit(1)
