import time
import threading
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Deque
from enum import Enum

from ._no_update import NoUpdate
from .exceptions import PreventUpdate


class CallbackResultType(Enum):
    SUCCESS = "success"
    PREVENT_UPDATE = "prevent_update"
    NO_UPDATE = "no_update"
    EXCEPTION = "exception"


@dataclass
class CallbackExecutionRecord:
    callback_id: str
    start_time: float
    end_time: float
    duration: float
    result_type: CallbackResultType
    inputs: List[Dict[str, Any]]
    state: List[Dict[str, Any]]
    outputs: Optional[Dict[str, Any]] = None
    exception: Optional[str] = None
    exception_traceback: Optional[str] = None
    timestamp: float = field(default_factory=time.time)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "callback_id": self.callback_id,
            "start_time": self.start_time,
            "end_time": self.end_time,
            "duration": self.duration,
            "result_type": self.result_type.value,
            "inputs": self.inputs,
            "state": self.state,
            "outputs": self.outputs,
            "exception": self.exception,
            "exception_traceback": self.exception_traceback,
            "timestamp": self.timestamp,
        }


class CallbackProfiler:
    _instance: Optional["CallbackProfiler"] = None
    _lock: threading.Lock = threading.Lock()

    def __new__(cls) -> "CallbackProfiler":
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super().__new__(cls)
                    cls._instance._initialized = False
        return cls._instance

    def __init__(self):
        if self._initialized:
            return
        self._initialized = True
        self._enabled: bool = False
        self._max_history: int = 50
        self._callback_history: Dict[str, Deque[CallbackExecutionRecord]] = {}
        self._history_lock: threading.Lock = threading.Lock()

    def enable(self, max_history: int = 50) -> None:
        self._enabled = True
        self._max_history = max_history

    def disable(self) -> None:
        self._enabled = False

    @property
    def enabled(self) -> bool:
        return self._enabled

    def _ensure_callback_history(self, callback_id: str) -> Deque[CallbackExecutionRecord]:
        if callback_id not in self._callback_history:
            self._callback_history[callback_id] = deque(maxlen=self._max_history)
        return self._callback_history[callback_id]

    def record_execution(
        self,
        callback_id: str,
        start_time: float,
        inputs: List[Dict[str, Any]],
        state: List[Dict[str, Any]],
        result: Any = None,
        exception: Optional[Exception] = None,
        output_value: Optional[Dict[str, Any]] = None,
    ) -> CallbackExecutionRecord:
        if not self._enabled:
            end_time = time.time()
            return CallbackExecutionRecord(
                callback_id=callback_id,
                start_time=start_time,
                end_time=end_time,
                duration=end_time - start_time,
                result_type=CallbackResultType.SUCCESS,
                inputs=inputs,
                state=state,
            )

        end_time = time.time()
        duration = end_time - start_time

        result_type = CallbackResultType.SUCCESS
        exception_str = None
        exception_tb = None

        if exception is not None:
            if isinstance(exception, PreventUpdate):
                result_type = CallbackResultType.PREVENT_UPDATE
            else:
                result_type = CallbackResultType.EXCEPTION
                exception_str = str(exception)
                import traceback
                exception_tb = traceback.format_exc()
        elif NoUpdate.is_no_update(result):
            result_type = CallbackResultType.NO_UPDATE
        elif isinstance(result, (list, tuple)):
            if any(NoUpdate.is_no_update(r) for r in result):
                result_type = CallbackResultType.NO_UPDATE

        record = CallbackExecutionRecord(
            callback_id=callback_id,
            start_time=start_time,
            end_time=end_time,
            duration=duration,
            result_type=result_type,
            inputs=inputs,
            state=state,
            outputs=output_value,
            exception=exception_str,
            exception_traceback=exception_tb,
        )

        with self._history_lock:
            history = self._ensure_callback_history(callback_id)
            history.append(record)

        return record

    def get_history(self, callback_id: str) -> List[CallbackExecutionRecord]:
        with self._history_lock:
            if callback_id not in self._callback_history:
                return []
            return list(self._callback_history[callback_id])

    def get_all_history(self) -> Dict[str, List[CallbackExecutionRecord]]:
        with self._history_lock:
            return {
                cb_id: list(records)
                for cb_id, records in self._callback_history.items()
            }

    def get_latest_execution(self, callback_id: str) -> Optional[CallbackExecutionRecord]:
        history = self.get_history(callback_id)
        return history[-1] if history else None

    def clear_history(self, callback_id: Optional[str] = None) -> None:
        with self._history_lock:
            if callback_id:
                if callback_id in self._callback_history:
                    self._callback_history[callback_id].clear()
            else:
                self._callback_history.clear()


callback_profiler = CallbackProfiler()
