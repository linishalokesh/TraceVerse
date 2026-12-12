from dataclasses import dataclass
from typing import Any

@dataclass
class Order:
    """A priced order."""
    id: int
    user_id: int
    items: list[Any]
    total: float


class ValidationError(Exception):
    pass
