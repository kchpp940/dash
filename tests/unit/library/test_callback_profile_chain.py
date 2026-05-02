"""
单元测试：验证 callback response -> profile 链路

测试场景：
1. Server-Timing 头的生成（用于 profile 记录）
2. 完整响应结构与前端解析的匹配
3. record_timing API 的使用
"""

import json
import pytest
import requests
from time import sleep

from dash import Dash, Output, Input, html, callback_context
from dash._callback_context import context_value
from dash._utils import AttributeDict


class TestServerTimingHeader:
    """测试 Server-Timing 头生成"""

    def test_record_timing_api(self, dash_thread_server):
        """测试 callback_context.record_timing API"""
        app = Dash(__name__)
        app.layout = html.Div([
            html.Button(id="btn", n_clicks=0),
            html.Div(id="output")
        ])

        @app.callback(
            Output("output", "children"),
            Input("btn", "n_clicks")
        )
        def update_output(n):
            callback_context.record_timing("custom_metric", 123.45)
            callback_context.record_timing("db_query", 500)
            return f"Clicked {n} times"

        dash_thread_server(app, debug=True, use_reloader=False, use_debugger=True)

        response = requests.post(
            dash_thread_server.url + "/_dash-update-component",
            json={
                "output": "output.children",
                "outputs": {"id": "output", "property": "children"},
                "inputs": [{"id": "btn", "property": "n_clicks", "value": 1}],
                "changedPropIds": ["btn.n_clicks"],
            },
        )

        assert response.status_code == 200
        assert "Server-Timing" in response.headers
        
        st = response.headers["Server-Timing"]
        timing_parts = st.split(", ")
        
        timing_dict = {}
        for part in timing_parts:
            if ";dur=" in part:
                name, dur_str = part.split(";dur=")
                timing_dict[name.strip()] = float(dur_str)
        
        assert "__dash_server" in timing_dict
        assert timing_dict["custom_metric"] == 123.45
        assert timing_dict["db_query"] == 500.0

    def test_response_structure_matches_frontend_expectations(self, dash_thread_server):
        """测试响应结构是否符合前端 parseCallbackResponse 的预期"""
        app = Dash(__name__)
        app.layout = html.Div([
            html.Button(id="btn", n_clicks=0),
            html.Div(id="out1"),
            html.Div(id="out2")
        ])

        @app.callback(
            [Output("out1", "children"), Output("out2", "children")],
            Input("btn", "n_clicks")
        )
        def update_outputs(n):
            return f"Output 1: {n}", f"Output 2: {n}"

        dash_thread_server(app, debug=True, use_reloader=False, use_debugger=True)

        response = requests.post(
            dash_thread_server.url + "/_dash-update-component",
            json={
                "output": "..out1.children...out2.children",
                "outputs": [
                    {"id": "out1", "property": "children"},
                    {"id": "out2", "property": "children"}
                ],
                "inputs": [{"id": "btn", "property": "n_clicks", "value": 5}],
                "changedPropIds": ["btn.n_clicks"],
            },
        )

        assert response.status_code == 200
        data = response.json()
        
        assert data["multi"] is True
        assert "response" in data
        assert "out1" in data["response"]
        assert "out2" in data["response"]
        assert data["response"]["out1"]["children"] == "Output 1: 5"
        assert data["response"]["out2"]["children"] == "Output 2: 5"

    def test_partial_no_update_response(self, dash_thread_server):
        """测试部分 no_update 的响应结构"""
        from dash import no_update
        
        app = Dash(__name__)
        app.layout = html.Div([
            html.Button(id="btn", n_clicks=0),
            html.Div(id="out1", children="initial1"),
            html.Div(id="out2", children="initial2"),
            html.Div(id="out3", children="initial3")
        ])

        @app.callback(
            [Output("out1", "children"), Output("out2", "children"), Output("out3", "children")],
            Input("btn", "n_clicks")
        )
        def update_outputs(n):
            if n == 0:
                return no_update, no_update, no_update
            return (
                f"updated1: {n}",
                no_update,
                f"updated3: {n}"
            )

        dash_thread_server(app, debug=True, use_reloader=False, use_debugger=True)

        response = requests.post(
            dash_thread_server.url + "/_dash-update-component",
            json={
                "output": "..out1.children...out2.children...out3.children",
                "outputs": [
                    {"id": "out1", "property": "children"},
                    {"id": "out2", "property": "children"},
                    {"id": "out3", "property": "children"}
                ],
                "inputs": [{"id": "btn", "property": "n_clicks", "value": 3}],
                "changedPropIds": ["btn.n_clicks"],
            },
        )

        assert response.status_code == 200
        data = response.json()
        
        assert data["multi"] is True
        assert "out1" in data["response"]
        assert "out2" not in data["response"]
        assert "out3" in data["response"]


class TestPreventUpdateBehavior:
    """测试 PreventUpdate 行为"""

    def test_full_prevent_update_returns_204(self, dash_thread_server):
        """测试全 PreventUpdate 返回 204 状态码"""
        from dash.exceptions import PreventUpdate
        
        app = Dash(__name__)
        app.layout = html.Div([
            html.Button(id="btn", n_clicks=0),
            html.Div(id="output")
        ])

        @app.callback(
            Output("output", "children"),
            Input("btn", "n_clicks")
        )
        def update_output(n):
            if n == 0:
                return "initial"
            raise PreventUpdate("skip update")

        dash_thread_server(app, debug=True, use_reloader=False, use_debugger=True)

        response = requests.post(
            dash_thread_server.url + "/_dash-update-component",
            json={
                "output": "output.children",
                "outputs": {"id": "output", "property": "children"},
                "inputs": [{"id": "btn", "property": "n_clicks", "value": 5}],
                "changedPropIds": ["btn.n_clicks"],
            },
        )

        assert response.status_code == 204
        assert response.content == b""


class TestSideUpdateResponse:
    """测试 sideUpdate 响应"""

    def test_set_props_generates_side_update(self, dash_thread_server):
        """测试 set_props 生成 sideUpdate 字段"""
        from dash import set_props
        
        app = Dash(__name__)
        app.layout = html.Div([
            html.Button(id="btn", n_clicks=0),
            html.Div(id="main-output"),
            html.Div(id="side-output-1"),
            html.Div(id="side-output-2")
        ])

        @app.callback(
            Output("main-output", "children"),
            Input("btn", "n_clicks")
        )
        def update_output(n):
            set_props("side-output-1", {"children": f"side 1: {n}"})
            set_props("side-output-2", {"style": {"color": "red"}})
            return f"main: {n}"

        dash_thread_server(app, debug=True, use_reloader=False, use_debugger=True)

        response = requests.post(
            dash_thread_server.url + "/_dash-update-component",
            json={
                "output": "main-output.children",
                "outputs": {"id": "main-output", "property": "children"},
                "inputs": [{"id": "btn", "property": "n_clicks", "value": 10}],
                "changedPropIds": ["btn.n_clicks"],
            },
        )

        assert response.status_code == 200
        data = response.json()
        
        assert data["multi"] is True
        assert "response" in data
        assert "sideUpdate" in data
        
        assert data["response"]["main-output"]["children"] == "main: 10"
        assert data["sideUpdate"]["side-output-1"]["children"] == "side 1: 10"
        assert data["sideUpdate"]["side-output-2"]["style"] == {"color": "red"}


class TestErrorHandlerResponse:
    """测试 on_error 处理器的响应"""

    def test_callback_error_handler_returns_value(self, dash_thread_server):
        """测试 on_error 处理器返回值作为响应"""
        app = Dash(__name__)
        app.layout = html.Div([
            html.Button(id="btn", n_clicks=0),
            html.Div(id="output"),
            html.Div(id="error-msg")
        ])

        def error_handler(err):
            from dash import set_props
            set_props("error-msg", {"children": f"Error handled: {err}"})
            return "fallback value"

        @app.callback(
            Output("output", "children"),
            Input("btn", "n_clicks"),
            on_error=error_handler,
            prevent_initial_call=True
        )
        def update_output(n):
            raise ValueError("test error")

        dash_thread_server(app, debug=True, use_reloader=False, use_debugger=True)

        response = requests.post(
            dash_thread_server.url + "/_dash-update-component",
            json={
                "output": "output.children",
                "outputs": {"id": "output", "property": "children"},
                "inputs": [{"id": "btn", "property": "n_clicks", "value": 1}],
                "changedPropIds": ["btn.n_clicks"],
            },
        )

        assert response.status_code == 200
        data = response.json()
        
        assert data["multi"] is True
        assert data["response"]["output"]["children"] == "fallback value"
        assert "sideUpdate" in data
        assert "error-msg" in data["sideUpdate"]


class TestResponseJsonStructure:
    """测试响应 JSON 结构的完整性"""

    def test_complete_response_structure(self, dash_thread_server):
        """测试完整响应结构包含所有预期字段"""
        from dash import set_props
        
        app = Dash(__name__)
        app.layout = html.Div([
            html.Button(id="btn", n_clicks=0),
            html.Div(id="out1"),
            html.Div(id="out2"),
            html.Div(id="side-out")
        ])

        @app.callback(
            [Output("out1", "children"), Output("out2", "style")],
            Input("btn", "n_clicks")
        )
        def update_outputs(n):
            callback_context.record_timing("custom_step", 42.5)
            set_props("side-out", {"children": f"side: {n}"})
            return (
                f"value: {n}",
                {"color": "blue", "fontSize": "14px"}
            )

        dash_thread_server(app, debug=True, use_reloader=False, use_debugger=True)

        response = requests.post(
            dash_thread_server.url + "/_dash-update-component",
            json={
                "output": "..out1.children...out2.style",
                "outputs": [
                    {"id": "out1", "property": "children"},
                    {"id": "out2", "property": "style"}
                ],
                "inputs": [{"id": "btn", "property": "n_clicks", "value": 7}],
                "changedPropIds": ["btn.n_clicks"],
            },
        )

        assert response.status_code == 200
        data = response.json()
        
        assert data["multi"] is True
        
        assert "out1" in data["response"]
        assert data["response"]["out1"]["children"] == "value: 7"
        
        assert "out2" in data["response"]
        assert data["response"]["out2"]["style"] == {"color": "blue", "fontSize": "14px"}
        
        assert "sideUpdate" in data
        assert data["sideUpdate"]["side-out"]["children"] == "side: 7"
        
        assert "Server-Timing" in response.headers
        st = response.headers["Server-Timing"]
        assert "custom_step;dur=42.5" in st

    def test_response_json_serializable(self, dash_thread_server):
        """测试响应可以正确序列化为 JSON"""
        app = Dash(__name__)
        app.layout = html.Div([
            html.Button(id="btn", n_clicks=0),
            html.Div(id="output")
        ])

        @app.callback(
            Output("output", "children"),
            Input("btn", "n_clicks")
        )
        def update_output(n):
            return {
                "nested": {
                    "value": n,
                    "list": [1, 2, 3],
                    "empty_list": [],
                    "empty_dict": {}
                },
                "none_value": None
            }

        dash_thread_server(app, debug=True, use_reloader=False, use_debugger=True)

        response = requests.post(
            dash_thread_server.url + "/_dash-update-component",
            json={
                "output": "output.children",
                "outputs": {"id": "output", "property": "children"},
                "inputs": [{"id": "btn", "property": "n_clicks", "value": 5}],
                "changedPropIds": ["btn.n_clicks"],
            },
        )

        assert response.status_code == 200
        
        try:
            data = response.json()
        except json.JSONDecodeError:
            pytest.fail("Response should be valid JSON")
        
        assert data["multi"] is True
        assert data["response"]["output"]["children"]["nested"]["value"] == 5
        assert data["response"]["output"]["children"]["nested"]["list"] == [1, 2, 3]
