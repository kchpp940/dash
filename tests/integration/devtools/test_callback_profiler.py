import pytest
from time import sleep

from dash import Dash, Output, Input, State, html, no_update
from dash.exceptions import PreventUpdate


class TestCallbackProfiler:
    def test_profiler_basic_enable_disable(self):
        from dash._callback_profiler import callback_profiler, CallbackResultType

        callback_profiler.disable()
        assert callback_profiler.enabled is False

        callback_profiler.enable(max_history=10)
        assert callback_profiler.enabled is True
        assert callback_profiler.max_history == 10

        callback_profiler.disable()
        assert callback_profiler.enabled is False

    def test_profiler_record_execution(self):
        from dash._callback_profiler import callback_profiler, CallbackResultType

        callback_profiler.enable(max_history=10)

        callback_profiler.record_execution(
            callback_id="test-callback-1",
            start_time=0,
            inputs=[{"id": "input1", "property": "value", "value": 1}],
            state=[{"id": "state1", "property": "data", "value": "state-value"}],
            result={"output1": {"value": "result"}},
        )

        history = callback_profiler.get_history("test-callback-1")
        assert len(history) == 1
        record = history[0]
        assert record.callback_id == "test-callback-1"
        assert record.result_type == CallbackResultType.SUCCESS
        assert len(record.inputs) == 1
        assert len(record.states) == 1

        all_history = callback_profiler.get_all_history()
        assert "test-callback-1" in all_history

    def test_profiler_exception_handling(self):
        from dash._callback_profiler import callback_profiler, CallbackResultType

        callback_profiler.enable(max_history=10)

        try:
            raise ValueError("Test exception")
        except Exception as e:
            callback_profiler.record_execution(
                callback_id="test-exception-callback",
                start_time=0,
                inputs=[],
                state=[],
                exception=e,
            )

        history = callback_profiler.get_history("test-exception-callback")
        assert len(history) == 1
        record = history[0]
        assert record.result_type == CallbackResultType.EXCEPTION
        assert record.exception is not None
        assert "Test exception" in str(record.exception)

    def test_profiler_prevent_update(self):
        from dash._callback_profiler import callback_profiler, CallbackResultType

        callback_profiler.enable(max_history=10)

        try:
            raise PreventUpdate()
        except PreventUpdate as e:
            callback_profiler.record_execution(
                callback_id="test-prevent-update",
                start_time=0,
                inputs=[],
                state=[],
                exception=e,
            )

        history = callback_profiler.get_history("test-prevent-update")
        assert len(history) == 1
        record = history[0]
        assert record.result_type == CallbackResultType.PREVENT_UPDATE

    def test_profiler_no_update(self):
        from dash._callback_profiler import callback_profiler, CallbackResultType

        callback_profiler.enable(max_history=10)

        callback_profiler.record_execution(
            callback_id="test-no-update",
            start_time=0,
            inputs=[],
            state=[],
            result=no_update,
        )

        history = callback_profiler.get_history("test-no-update")
        assert len(history) == 1
        record = history[0]
        assert record.result_type == CallbackResultType.NO_UPDATE

    def test_profiler_max_history_limit(self):
        from dash._callback_profiler import callback_profiler

        callback_profiler.enable(max_history=3)

        for i in range(5):
            callback_profiler.record_execution(
                callback_id="test-limited",
                start_time=0,
                inputs=[{"id": "input", "property": "value", "value": i}],
                state=[],
                result={"output": {"value": i}},
            )

        history = callback_profiler.get_history("test-limited")
        assert len(history) == 3

        assert history[0].inputs[0]["value"] == 2
        assert history[1].inputs[0]["value"] == 3
        assert history[2].inputs[0]["value"] == 4

    def test_profiler_clear_history(self):
        from dash._callback_profiler import callback_profiler

        callback_profiler.enable(max_history=10)

        callback_profiler.record_execution(
            callback_id="test-clear-1",
            start_time=0,
            inputs=[],
            state=[],
            result={},
        )
        callback_profiler.record_execution(
            callback_id="test-clear-2",
            start_time=0,
            inputs=[],
            state=[],
            result={},
        )

        assert len(callback_profiler.get_history("test-clear-1")) == 1
        assert len(callback_profiler.get_history("test-clear-2")) == 1

        callback_profiler.clear_history("test-clear-1")
        assert len(callback_profiler.get_history("test-clear-1")) == 0
        assert len(callback_profiler.get_history("test-clear-2")) == 1

        callback_profiler.clear_all_history()
        assert len(callback_profiler.get_history("test-clear-2")) == 0

    def test_profiler_disabled_does_not_record(self):
        from dash._callback_profiler import callback_profiler

        callback_profiler.disable()

        callback_profiler.record_execution(
            callback_id="test-disabled",
            start_time=0,
            inputs=[],
            state=[],
            result={},
        )

        history = callback_profiler.get_history("test-disabled")
        assert len(history) == 0

    def test_profiler_record_to_dict(self):
        from dash._callback_profiler import callback_profiler, CallbackResultType

        callback_profiler.enable(max_history=10)

        callback_profiler.record_execution(
            callback_id="test-to-dict",
            start_time=0,
            inputs=[{"id": "input1", "property": "value", "value": "test"}],
            state=[],
            result={"output1": {"value": "result"}},
        )

        history = callback_profiler.get_history("test-to-dict")
        assert len(history) == 1
        record_dict = history[0].to_dict()

        assert record_dict["callback_id"] == "test-to-dict"
        assert record_dict["result_type"] == "SUCCESS"
        assert len(record_dict["inputs"]) == 1
        assert "execution_time_ms" in record_dict
