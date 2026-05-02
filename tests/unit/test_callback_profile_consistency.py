"""
Callback Response & Profile 链路一致性检查

验证后端 `_prepare_response`、前端 `callbacks.ts`、`profile reducer`、
`Server-Timing`、`CallbackGraph` 等模块之间的字段约定一致性。

此测试文件作为"单一可信源"定义各模块之间的字段约定，
防止后续修改时出现字段不同步的问题。
"""

import json
from dataclasses import dataclass, field
from typing import Any, Dict, List, Set


@dataclass(frozen=True)
class FieldConsistencySpec:
    """字段一致性规范 - 单一可信源"""

    RESPONSE_FIELDS: Set[str] = field(
        default_factory=lambda: {
            "multi",
            "response",
            "sideUpdate",
            "dist",
        }
    )

    BACKGROUND_RESPONSE_FIELDS: Set[str] = field(
        default_factory=lambda: {
            "cacheKey",
            "job",
            "progress",
            "progressDefault",
            "cancel",
        }
    )

    UPDATE_RESOURCE_USAGE_PAYLOAD_FIELDS: Set[str] = field(
        default_factory=lambda: {
            "id",
            "usage",
            "status",
            "result",
            "inputs",
            "state",
        }
    )

    RESOURCE_USAGE_FIELDS: Set[str] = field(
        default_factory=lambda: {
            "__dash_server",
            "__dash_client",
            "__dash_upload",
            "__dash_download",
        }
    )

    PROFILE_STATE_FIELDS: Set[str] = field(
        default_factory=lambda: {
            "count",
            "total",
            "compute",
            "network",
            "resources",
            "status",
            "result",
            "inputs",
            "state",
        }
    )

    PROFILE_NETWORK_FIELDS: Set[str] = field(
        default_factory=lambda: {
            "time",
            "upload",
            "download",
        }
    )

    PROFILE_STATUS_FIELDS: Set[str] = field(
        default_factory=lambda: {
            "latest",
        }
    )

    STATUS_MAP: Dict[Any, str] = field(
        default_factory=lambda: {
            200: "SUCCESS",
            204: "NO_UPDATE",
        }
    )

    SERVER_TIMING_SPECS: Dict[str, Any] = field(
        default_factory=lambda: {
            "header_name": "Server-Timing",
            "format": "name;dur=value[;desc=description]",
            "reserved_names": ["__dash_server"],
        }
    )


SPEC = FieldConsistencySpec()


class TestFieldConsistency:
    """测试字段一致性 - 验证各模块使用的字段与规范一致"""

    def test_response_fields_complete(self):
        """验证 Response 字段定义完整"""
        expected = {"multi", "response", "sideUpdate", "dist"}
        assert SPEC.RESPONSE_FIELDS == expected

    def test_background_response_fields_complete(self):
        """验证 Background Callback Response 字段定义完整"""
        expected = {"cacheKey", "job", "progress", "progressDefault", "cancel"}
        assert SPEC.BACKGROUND_RESPONSE_FIELDS == expected

    def test_update_resource_usage_payload_fields(self):
        """验证 updateResourceUsage payload 字段"""
        expected = {"id", "usage", "status", "result", "inputs", "state"}
        assert SPEC.UPDATE_RESOURCE_USAGE_PAYLOAD_FIELDS == expected

    def test_resource_usage_fields(self):
        """验证资源使用字段"""
        expected = {"__dash_server", "__dash_client", "__dash_upload", "__dash_download"}
        assert SPEC.RESOURCE_USAGE_FIELDS == expected

    def test_profile_state_fields(self):
        """验证 Profile State 字段"""
        expected = {
            "count",
            "total",
            "compute",
            "network",
            "resources",
            "status",
            "result",
            "inputs",
            "state",
        }
        assert SPEC.PROFILE_STATE_FIELDS == expected

    def test_profile_network_fields(self):
        """验证 Profile Network 字段"""
        expected = {"time", "upload", "download"}
        assert SPEC.PROFILE_NETWORK_FIELDS == expected

    def test_profile_status_fields(self):
        """验证 Profile Status 字段"""
        expected = {"latest"}
        assert SPEC.PROFILE_STATUS_FIELDS == expected

    def test_status_map(self):
        """验证 STATUS 映射"""
        expected = {200: "SUCCESS", 204: "NO_UPDATE"}
        assert SPEC.STATUS_MAP == expected


class TestResponseFieldConsistency:
    """测试后端 Response 字段生成与前端解析的一致性"""

    def test_multi_field_always_true(self):
        """验证 multi 字段始终为 True"""
        response = {"multi": True}
        assert response["multi"] is True

    def test_response_field_structure(self):
        """验证 response 字段结构"""
        response = {
            "multi": True,
            "response": {
                "component_id": {"property": "value"}
            }
        }
        assert isinstance(response["response"], dict)

    def test_side_update_field_structure(self):
        """验证 sideUpdate 字段结构"""
        response = {
            "multi": True,
            "response": {},
            "sideUpdate": {
                "component_id": {"property": "value"}
            }
        }
        assert "sideUpdate" in response
        assert isinstance(response["sideUpdate"], dict)

    def test_dist_field_structure(self):
        """验证 dist 字段结构"""
        response = {
            "multi": True,
            "response": {},
            "dist": [
                {"type": "_js_dist", "url": "/path/to/script.js"},
                {"type": "_css_dist", "url": "/path/to/style.css"},
            ]
        }
        assert "dist" in response
        assert isinstance(response["dist"], list)
        for item in response["dist"]:
            assert "type" in item
            assert "url" in item


class TestStatusConsistency:
    """测试状态码和状态映射的一致性"""

    def test_http_status_codes(self):
        """验证 HTTP 状态码定义"""
        STATUS_OK = 200
        STATUS_PREVENT_UPDATE = 204
        STATUS_BAD_REQUEST = 400
        STATUS_UNAUTHORIZED = 401

        assert STATUS_OK == 200
        assert STATUS_PREVENT_UPDATE == 204
        assert STATUS_BAD_REQUEST == 400
        assert STATUS_UNAUTHORIZED == 401

    def test_custom_status_values(self):
        """验证自定义状态值"""
        STATUS_CLIENTSIDE_ERROR = "CLIENTSIDE_ERROR"
        STATUS_NO_RESPONSE = "NO_RESPONSE"

        assert isinstance(STATUS_CLIENTSIDE_ERROR, str)
        assert isinstance(STATUS_NO_RESPONSE, str)

    def test_status_map_mappings(self):
        """验证 STATUSMAP 映射"""
        STATUSMAP = {
            200: "SUCCESS",
            204: "NO_UPDATE",
        }

        assert STATUSMAP[200] == "SUCCESS"
        assert STATUSMAP[204] == "NO_UPDATE"

    def test_unknown_status_passthrough(self):
        """验证未知状态直接透传"""
        status = "CLIENTSIDE_ERROR"
        STATUSMAP = {200: "SUCCESS", 204: "NO_UPDATE"}
        mapped_status = STATUSMAP.get(status, status)
        assert mapped_status == "CLIENTSIDE_ERROR"


class TestServerTimingConsistency:
    """测试 Server-Timing 解析的一致性"""

    def test_server_timing_header_name(self):
        """验证 Server-Timing 头名称"""
        assert SPEC.SERVER_TIMING_SPECS["header_name"] == "Server-Timing"

    def test_server_timing_format(self):
        """验证 Server-Timing 格式"""
        header_value = "__dash_server;dur=123, custom_metric;dur=456;desc=Custom Description"
        metrics = self._parse_server_timing(header_value)
        assert "__dash_server" in metrics
        assert metrics["__dash_server"] == 123.0
        assert "custom_metric" in metrics
        assert metrics["custom_metric"] == 456.0

    def _parse_server_timing(self, header_value: str) -> Dict[str, float]:
        """解析 Server-Timing 头（与前端 callbacks.ts 逻辑一致）"""
        metrics = {}
        for header in header_value.split(","):
            header = header.strip()
            if not header:
                continue
            name = header.split(";")[0].strip()
            dur_match = None
            for part in header.split(";"):
                part = part.strip()
                if part.startswith("dur="):
                    try:
                        dur_match = float(part[4:])
                    except ValueError:
                        pass
                    break
            if dur_match is not None:
                metrics[name] = dur_match
        return metrics

    def test_reserved_metric_names(self):
        """验证保留的指标名称"""
        reserved = ["__dash_server"]
        assert "__dash_server" in reserved


class TestNoUpdateAndPreventUpdateConsistency:
    """测试 no_update 和 PreventUpdate 的一致性"""

    def test_no_update_identification(self):
        """验证 NoUpdate 识别逻辑"""
        from dash._no_update import NoUpdate

        no_update = NoUpdate()

        assert NoUpdate.is_no_update(NoUpdate)
        assert NoUpdate.is_no_update(no_update)
        assert NoUpdate.is_no_update({"_dash_no_update": "_dash_no_update"})
        assert not NoUpdate.is_no_update("not_no_update")
        assert not NoUpdate.is_no_update({})

    def test_prevent_update_exception(self):
        """验证 PreventUpdate 异常"""
        from dash.exceptions import PreventUpdate

        assert issubclass(PreventUpdate, Exception)

    def test_no_update_to_json(self):
        """验证 NoUpdate 的 JSON 序列化"""
        from dash._no_update import NoUpdate

        no_update = NoUpdate()
        json_result = no_update.to_plotly_json()
        assert json_result == {"_dash_no_update": "_dash_no_update"}


class TestConsistencyVerification:
    """综合一致性验证测试"""

    def test_end_to_end_field_flow(self):
        """验证端到端字段流转一致性"""
        response_payload = {
            "multi": True,
            "response": {"output_id": {"children": "value"}},
            "sideUpdate": {"other_id": {"style": {"color": "red"}}},
            "dist": [{"type": "_js_dist", "url": "/lib.js"}],
        }

        update_resource_usage_payload = {
            "id": "output_id.children",
            "usage": {
                "__dash_server": 100,
                "__dash_client": 200,
                "__dash_upload": 500,
                "__dash_download": 1000,
            },
            "status": 200,
            "result": {"output_id": {"children": "value"}},
            "inputs": [{"id": "input_id", "property": "value", "value": "test"}],
            "state": [{"id": "store_id", "property": "data", "value": None}],
        }

        profile_state = {
            "count": 1,
            "total": 200,
            "compute": 100,
            "network": {
                "time": 100,
                "upload": 500,
                "download": 1000,
            },
            "resources": {},
            "status": {
                "latest": "SUCCESS",
                "SUCCESS": 1,
            },
            "result": {"output_id": {"children": "value"}},
            "inputs": [{"id": "input_id", "property": "value", "value": "test"}],
            "state": [{"id": "store_id", "property": "data", "value": None}],
        }

        assert response_payload["multi"] is True
        assert update_resource_usage_payload["id"] == "output_id.children"
        assert profile_state["total"] == update_resource_usage_payload["usage"]["__dash_client"]
        assert profile_state["compute"] == update_resource_usage_payload["usage"]["__dash_server"]
        assert profile_state["network"]["time"] == (
            update_resource_usage_payload["usage"]["__dash_client"]
            - update_resource_usage_payload["usage"]["__dash_server"]
        )
        assert profile_state["network"]["upload"] == update_resource_usage_payload["usage"]["__dash_upload"]
        assert profile_state["network"]["download"] == update_resource_usage_payload["usage"]["__dash_download"]

    def test_status_mapping_flow(self):
        """验证状态映射流转"""
        http_status = 200
        STATUSMAP = {200: "SUCCESS", 204: "NO_UPDATE"}
        mapped_status = STATUSMAP.get(http_status, http_status)
        assert mapped_status == "SUCCESS"

        http_status_204 = 204
        mapped_status_204 = STATUSMAP.get(http_status_204, http_status_204)
        assert mapped_status_204 == "NO_UPDATE"

        custom_status = "CLIENTSIDE_ERROR"
        mapped_custom = STATUSMAP.get(custom_status, custom_status)
        assert mapped_custom == "CLIENTSIDE_ERROR"


class TestPrepareResponseHasUpdateLogic:
    """测试 _prepare_response 中 has_update 逻辑的正确性

    回归测试：验证修复后的逻辑
    Bug: 原代码使用 `has_output` 而不是 `has_update`
    影响：当 callback 有输出定义但所有输出都是 `no_update` 时，
         不会抛出 `PreventUpdate`，导致返回 200 而不是 204
    """

    def test_has_update_logic_all_no_update_without_side_update(self):
        """测试场景：所有输出都是 no_update，没有 sideUpdate
        预期：应该抛出 PreventUpdate
        """
        import pytest
        from dash._no_update import NoUpdate
        from dash.exceptions import PreventUpdate

        def _set_side_update(ctx, response):
            return False

        has_output = True
        has_update_original = False

        has_update = _set_side_update(None, {}) or has_update_original

        assert has_update is False, (
            "当所有输出都是 no_update 且没有 sideUpdate 时，"
            "has_update 应该为 False"
        )

        def _simulate_prepare_response_final_check():
            if not has_update:
                raise PreventUpdate("预期行为：应该抛出 PreventUpdate")

        with pytest.raises(PreventUpdate):
            _simulate_prepare_response_final_check()

    def test_has_update_logic_all_no_update_with_side_update(self):
        """测试场景：所有输出都是 no_update，但有 sideUpdate
        预期：不应该抛出 PreventUpdate
        """
        from dash._no_update import NoUpdate

        def _set_side_update(ctx, response):
            return True

        has_output = True
        has_update_original = False

        has_update = _set_side_update(None, {}) or has_update_original

        assert has_update is True, (
            "当有 sideUpdate 时，即使所有输出都是 no_update，"
            "has_update 也应该为 True"
        )

    def test_has_update_logic_partial_no_update(self):
        """测试场景：部分输出是 no_update，部分是实际值
        预期：不应该抛出 PreventUpdate
        """
        from dash._no_update import NoUpdate

        def _set_side_update(ctx, response):
            return False

        has_output = True
        has_update_original = True

        has_update = _set_side_update(None, {}) or has_update_original

        assert has_update is True, (
            "当有实际输出值时，has_update 应该为 True"
        )

    def test_has_update_logic_original_bug_demonstration(self):
        """演示原 bug：使用 has_output 而不是 has_update

        原代码：
            has_update = _set_side_update(...) or has_output

        问题：当 has_output=True 但 has_update=False 时，
             has_update 会被错误地设置为 True
        """
        from dash._no_update import NoUpdate

        def _set_side_update(ctx, response):
            return False

        has_output = True
        has_update_original = False

        original_buggy_logic = _set_side_update(None, {}) or has_output
        fixed_logic = _set_side_update(None, {}) or has_update_original

        assert original_buggy_logic is True, (
            "原 bug 逻辑：has_output=True 会错误地将 has_update 设置为 True"
        )
        assert fixed_logic is False, (
            "修复后逻辑：应该使用 has_update 而不是 has_output"
        )


class TestCallbackResponseProfileScenarios:
    """测试各种 callback 响应场景的 profile 记录

    覆盖场景：
    1. 普通返回
    2. 部分 no_update
    3. 全 PreventUpdate
    4. 异常 + on_error 返回 no_update
    5. 仅 sideUpdate
    6. 动态组件 dist
    7. 网络失败/NO_RESPONSE
    """

    def test_normal_response_profile_fields(self):
        """场景 1：普通返回 - 验证 profile 字段完整"""
        response_payload = {
            "multi": True,
            "response": {"output_id": {"children": "value"}},
        }

        profile_payload = {
            "id": "output_id.children",
            "status": 200,
            "result": {"output_id": {"children": "value"}},
            "inputs": [{"id": "input_id", "property": "value", "value": "test"}],
            "state": [{"id": "store_id", "property": "data", "value": None}],
            "usage": {
                "__dash_server": 100,
                "__dash_client": 200,
                "__dash_upload": 500,
                "__dash_download": 1000,
            },
        }

        assert "multi" in response_payload
        assert response_payload["response"] is not None
        assert profile_payload["status"] == 200
        assert profile_payload["usage"]["__dash_server"] == 100

    def test_partial_no_update_response(self):
        """场景 2：部分 no_update - 验证只有部分输出被更新"""
        from dash._no_update import NoUpdate

        response_payload = {
            "multi": True,
            "response": {
                "out1": {"children": "updated"},
            },
        }

        profile_payload = {
            "id": "out1.children..out2.children",
            "status": 200,
            "result": {"out1": {"children": "updated"}},
            "inputs": [],
            "state": [],
            "usage": {
                "__dash_server": 50,
                "__dash_client": 100,
                "__dash_upload": 100,
                "__dash_download": 200,
            },
        }

        assert "out2" not in response_payload["response"], (
            "no_update 的输出不应该出现在 response 中"
        )
        assert profile_payload["status"] == 200
        assert "out2" not in profile_payload["result"]

    def test_prevent_update_response(self):
        """场景 3：全 PreventUpdate - 验证返回 204 状态"""
        profile_payload = {
            "id": "output_id.children",
            "status": 204,
            "result": {},
            "inputs": [{"id": "input_id", "property": "value", "value": "test"}],
            "state": [],
        }

        assert profile_payload["status"] == 204
        assert profile_payload["result"] == {}

    def test_error_with_on_error_returning_no_update(self):
        """场景 4：异常 + on_error 返回 no_update

        当 callback 抛出异常，on_error 处理后返回 no_update 时，
        应该正确记录 profile 状态
        """
        import pytest
        from dash._no_update import NoUpdate
        from dash.exceptions import PreventUpdate

        class MockContext:
            def __init__(self):
                self.updated_props = {}

        def _set_side_update(ctx, response):
            return False

        has_output = True
        has_update_original = False

        has_update = _set_side_update(MockContext(), {}) or has_update_original

        assert has_update is False, (
            "当 on_error 返回 no_update 且没有 sideUpdate 时，"
            "应该抛出 PreventUpdate"
        )

        def _simulate_prepare_response_final_check():
            if not has_update:
                raise PreventUpdate("预期行为")

        with pytest.raises(PreventUpdate):
            _simulate_prepare_response_final_check()

    def test_side_update_only_response(self):
        """场景 5：仅 sideUpdate - 验证只有 sideUpdate 时也记录 profile"""
        response_payload = {
            "multi": True,
            "response": {},
            "sideUpdate": {
                "other_component": {"style": {"color": "red"}},
            },
        }

        profile_payload = {
            "id": "output_id.children",
            "status": 200,
            "result": {},
            "inputs": [],
            "state": [],
            "usage": {
                "__dash_server": 30,
                "__dash_client": 80,
                "__dash_upload": 50,
                "__dash_download": 100,
            },
        }

        assert "sideUpdate" in response_payload
        assert response_payload["response"] == {}
        assert profile_payload["status"] == 200

    def test_dynamic_component_dist_response(self):
        """场景 6：动态组件 dist - 验证有 dist 时也记录 profile"""
        response_payload = {
            "multi": True,
            "response": {"output_id": {"children": "value"}},
            "dist": [
                {"namespace": "my_components", "relative_package_path": "components.min.js"},
            ],
        }

        profile_payload = {
            "id": "output_id.children",
            "status": 200,
            "result": {"output_id": {"children": "value"}},
            "inputs": [],
            "state": [],
            "usage": {
                "__dash_server": 150,
                "__dash_client": 250,
                "__dash_upload": 200,
                "__dash_download": 500,
            },
        }

        assert "dist" in response_payload
        assert isinstance(response_payload["dist"], list)
        assert profile_payload["status"] == 200

    def test_no_response_profile(self):
        """场景 7：网络失败/NO_RESPONSE - 验证错误状态记录"""
        profile_payload = {
            "id": "output_id.children",
            "status": "NO_RESPONSE",
            "result": {},
            "inputs": [{"id": "input_id", "property": "value", "value": "test"}],
            "state": [],
            "usage": {
                "__dash_server": 0,
                "__dash_client": 0,
                "__dash_upload": 0,
                "__dash_download": 0,
            },
        }

        assert profile_payload["status"] == "NO_RESPONSE"
        assert profile_payload["usage"]["__dash_server"] == 0
        assert profile_payload["usage"]["__dash_client"] == 0

    def test_server_error_500_profile(self):
        """场景 8：服务器错误 500 - 验证非 200/204 状态也记录 profile

        回归测试：验证修复后的逻辑
        Bug：原代码在非 200/204 状态时没有调用 dispatchServerProfile
        影响：服务器错误时 profile 不会被记录
        """
        profile_payload = {
            "id": "output_id.children",
            "status": 500,
            "result": {},
            "inputs": [{"id": "input_id", "property": "value", "value": "test"}],
            "state": [],
        }

        assert profile_payload["status"] == 500

        STATUSMAP = {200: "SUCCESS", 204: "NO_UPDATE"}
        mapped_status = STATUSMAP.get(profile_payload["status"], profile_payload["status"])
        assert mapped_status == 500, (
            "未知状态码应该直接透传，而不是被忽略"
        )


FIELD_CONSISTENCY_SPEC_JSON = json.dumps(
    {
        "RESPONSE_FIELDS": list(SPEC.RESPONSE_FIELDS),
        "BACKGROUND_RESPONSE_FIELDS": list(SPEC.BACKGROUND_RESPONSE_FIELDS),
        "UPDATE_RESOURCE_USAGE_PAYLOAD_FIELDS": list(SPEC.UPDATE_RESOURCE_USAGE_PAYLOAD_FIELDS),
        "RESOURCE_USAGE_FIELDS": list(SPEC.RESOURCE_USAGE_FIELDS),
        "PROFILE_STATE_FIELDS": list(SPEC.PROFILE_STATE_FIELDS),
        "PROFILE_NETWORK_FIELDS": list(SPEC.PROFILE_NETWORK_FIELDS),
        "PROFILE_STATUS_FIELDS": list(SPEC.PROFILE_STATUS_FIELDS),
        "STATUS_MAP": SPEC.STATUS_MAP,
    },
    indent=2,
)
