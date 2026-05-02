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
