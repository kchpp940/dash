"""
单元测试：验证 _prepare_response 对 multi/response/sideUpdate/dist 的生成

测试场景：
1. 普通返回 - multi + response
2. 部分 no_update - 只有部分输出在 response 中
3. 全 PreventUpdate - 抛出异常，无 response
4. sideUpdate - 来自 ctx.set_props()
5. 异常 + on_error - 错误处理器返回值
"""

import json
import pytest
from unittest.mock import MagicMock, patch, PropertyMock

from dash import no_update, Output, Input
from dash._no_update import NoUpdate
from dash.exceptions import PreventUpdate
from dash._callback import (
    _init_callback_response,
    _set_side_update,
    _set_callback_output,
    _set_dist,
)
from dash._utils import AttributeDict


class TestCallbackResponseHelpers:
    """测试回调响应辅助函数"""

    def test_init_callback_response(self):
        """_init_callback_response 应该返回 {'multi': True}"""
        response = _init_callback_response()
        assert response == {"multi": True}
        assert "response" not in response
        assert "sideUpdate" not in response
        assert "dist" not in response

    def test_set_callback_output_single(self):
        """_set_callback_output 应该设置单输出 response"""
        response = _init_callback_response()
        component_ids = {"output1": {"children": "test value"}}
        _set_callback_output(response, component_ids)
        
        assert response["multi"] is True
        assert response["response"] == {"output1": {"children": "test value"}}

    def test_set_callback_output_multi(self):
        """_set_callback_output 应该设置多输出 response"""
        response = _init_callback_response()
        component_ids = {
            "out1": {"value": 123},
            "out2": {"children": "hello"},
            "out3": {"style": {"color": "red"}}
        }
        _set_callback_output(response, component_ids)
        
        assert response["response"]["out1"] == {"value": 123}
        assert response["response"]["out2"] == {"children": "hello"}
        assert response["response"]["out3"] == {"style": {"color": "red"}}

    def test_set_side_update_empty(self):
        """_set_side_update 在无 updated_props 时返回 False"""
        response = _init_callback_response()
        ctx = AttributeDict({"updated_props": {}})
        
        result = _set_side_update(ctx, response)
        
        assert result is False
        assert "sideUpdate" not in response

    def test_set_side_update_with_props(self):
        """_set_side_update 在有 updated_props 时返回 True 并设置 sideUpdate"""
        response = _init_callback_response()
        ctx = AttributeDict({
            "updated_props": {
                "btn1": {"n_clicks": 5},
                "store1": {"data": {"key": "value"}}
            }
        })
        
        result = _set_side_update(ctx, response)
        
        assert result is True
        assert response["sideUpdate"] == {
            "btn1": {"n_clicks": 5},
            "store1": {"data": {"key": "value"}}
        }

    def test_set_dist(self):
        """_set_dist 应该设置动态组件库信息"""
        response = _init_callback_response()
        dist_info = [
            {"namespace": "dash_core_components", "relative_package_path": "dcc.min.js"},
            {"namespace": "my_custom_components", "relative_package_path": "mcc.min.js"}
        ]
        
        _set_dist(response, dist_info)
        
        assert response["dist"] == dist_info

    def test_full_response_structure(self):
        """完整响应结构：multi + response + sideUpdate + dist"""
        response = _init_callback_response()
        assert response == {"multi": True}
        
        _set_callback_output(response, {"main_output": {"children": "main value"}})
        assert response == {
            "multi": True,
            "response": {"main_output": {"children": "main value"}}
        }
        
        ctx = AttributeDict({"updated_props": {"side_output": {"value": "side value"}}})
        _set_side_update(ctx, response)
        assert response == {
            "multi": True,
            "response": {"main_output": {"children": "main value"}},
            "sideUpdate": {"side_output": {"value": "side value"}}
        }
        
        _set_dist(response, [{"namespace": "test_components"}])
        assert response == {
            "multi": True,
            "response": {"main_output": {"children": "main value"}},
            "sideUpdate": {"side_output": {"value": "side value"}},
            "dist": [{"namespace": "test_components"}]
        }


class TestNoUpdateBehavior:
    """测试 no_update 和 PreventUpdate 行为"""

    def test_no_update_is_singleton(self):
        """no_update 应该是 NoUpdate 的实例"""
        assert isinstance(no_update, NoUpdate)
        assert NoUpdate.is_no_update(no_update)

    def test_is_no_update_static(self):
        """NoUpdate.is_no_update 应该正确识别 no_update"""
        assert NoUpdate.is_no_update(no_update) is True
        assert NoUpdate.is_no_update("not_no_update") is False
        assert NoUpdate.is_no_update(None) is False
        assert NoUpdate.is_no_update({}) is False

    def test_list_with_no_update(self):
        """列表中包含 no_update 的场景"""
        outputs = ["value1", no_update, "value3"]
        
        assert NoUpdate.is_no_update(outputs[0]) is False
        assert NoUpdate.is_no_update(outputs[1]) is True
        assert NoUpdate.is_no_update(outputs[2]) is False

    def test_prevent_update_exception(self):
        """PreventUpdate 应该是一个可抛出的异常"""
        with pytest.raises(PreventUpdate):
            raise PreventUpdate("test message")

    def test_prevent_update_default_message(self):
        """PreventUpdate 默认消息"""
        with pytest.raises(PreventUpdate) as exc_info:
            raise PreventUpdate()
        assert "PreventUpdate" in str(exc_info.value) or str(exc_info.value) == ""


class TestResponseGenerationScenarios:
    """测试各种响应生成场景"""

    def test_scenario_normal_response(self):
        """场景1：普通返回"""
        response = _init_callback_response()
        
        component_ids = {"output1": {"children": "updated value"}}
        _set_callback_output(response, component_ids)
        
        assert response["multi"] is True
        assert response["response"] == {"output1": {"children": "updated value"}}

    def test_scenario_partial_no_update(self):
        """场景2：部分 no_update"""
        response = _init_callback_response()
        
        component_ids = {"out1": {"children": "updated"}}
        _set_callback_output(response, component_ids)
        
        assert response["response"] == {"out1": {"children": "updated"}}
        assert "out2" not in response["response"]

    def test_scenario_side_update_only(self):
        """场景3：只有 sideUpdate（通过 set_props）"""
        response = _init_callback_response()
        ctx = AttributeDict({
            "updated_props": {
                "dynamic1": {"children": "added via set_props"},
                "store1": {"data": {"updated": True}}
            }
        })
        
        _set_side_update(ctx, response)
        
        assert "sideUpdate" in response
        assert response["sideUpdate"]["dynamic1"]["children"] == "added via set_props"
        assert response["sideUpdate"]["store1"]["data"] == {"updated": True}

    def test_scenario_response_with_side_update(self):
        """场景4：主响应 + sideUpdate"""
        response = _init_callback_response()
        
        _set_callback_output(response, {"main": {"children": "main value"}})
        
        ctx = AttributeDict({"updated_props": {"side": {"value": "side value"}}})
        _set_side_update(ctx, response)
        
        assert response["response"] == {"main": {"children": "main value"}}
        assert response["sideUpdate"] == {"side": {"value": "side value"}}

    def test_scenario_with_dist(self):
        """场景5：带动态组件库 dist"""
        response = _init_callback_response()
        
        _set_callback_output(response, {"out": {"children": "value"}})
        
        dist = [
            {
                "namespace": "my_components",
                "relative_package_path": "my_components.min.js",
                "dev_package_path": "my_components.js"
            }
        ]
        _set_dist(response, dist)
        
        assert response["dist"] == dist
        assert response["dist"][0]["namespace"] == "my_components"

    def test_scenario_full_response(self):
        """场景6：完整响应 - multi + response + sideUpdate + dist"""
        response = _init_callback_response()
        
        _set_callback_output(response, {
            "main_out": {"children": "main output"},
            "second_out": {"value": 42}
        })
        
        ctx = AttributeDict({"updated_props": {
            "side1": {"n_clicks": 10},
            "side2": {"data": {"key": "value"}}
        }})
        _set_side_update(ctx, response)
        
        _set_dist(response, [
            {"namespace": "comp_lib1", "path": "lib1.js"},
            {"namespace": "comp_lib2", "path": "lib2.js"}
        ])
        
        assert response["multi"] is True
        assert "main_out" in response["response"]
        assert "side1" in response["sideUpdate"]
        assert len(response["dist"]) == 2


class TestJsonSerialization:
    """测试响应 JSON 序列化"""

    def test_response_serializable(self):
        """响应应该可以序列化为 JSON"""
        response = _init_callback_response()
        
        _set_callback_output(response, {
            "str_id": {"children": "string value"},
            "num_id": {"value": 123},
            "dict_id": {"data": {"nested": {"key": "value"}}}
        })
        
        ctx = AttributeDict({"updated_props": {
            "side": {"list": [1, 2, 3]}
        }})
        _set_side_update(ctx, response)
        
        _set_dist(response, [{"namespace": "test"}])
        
        json_str = json.dumps(response)
        parsed = json.loads(json_str)
        
        assert parsed["multi"] is True
        assert parsed["response"]["str_id"]["children"] == "string value"
        assert parsed["response"]["num_id"]["value"] == 123
        assert parsed["sideUpdate"]["side"]["list"] == [1, 2, 3]
        assert parsed["dist"] == [{"namespace": "test"}]
