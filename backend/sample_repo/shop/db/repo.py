import sqlite3


class OrderRepository:
    def __init__(self, path: str = ":memory:"):
        self._rows = {}
        self._next = 1
        self.path = path

    def next_id(self) -> int:
        n = self._next
        self._next += 1
        return n

    def save(self, order):
        try:
            self._rows[order.id] = order
        except sqlite3.Error:
            raise RuntimeError("db failure")
        finally:
            # Keep this example independent of an external database.
            pass

    def get(self, order_id):
        return self._rows.get(order_id)
