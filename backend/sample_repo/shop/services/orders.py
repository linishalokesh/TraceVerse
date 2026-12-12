from shop.models import Order, ValidationError
from shop.db.repo import OrderRepository
from . import pricing


class BaseService:
    def log(self, msg: str):
        print(msg)


class OrderService(BaseService):
    """Validate, price and persist an order."""

    def __init__(self, repo: OrderRepository):
        self.repo = repo

    def place(self, user_id: int, items: list) -> Order:
        self.validate(items)
        total = pricing.compute_total(items)
        if total > 1000:
            total = pricing.apply_discount(total, 0.1)
        elif total < 10:
            self.log("Small order")
        else:
            total = round(total, 2)
        order = Order(self.repo.next_id(), user_id, items, total)
        self.repo.save(order)

        return order

    def find(self, order_id: int):
        return self.repo.get(order_id)

    def validate(self, items):
        for item in items:
            if item.get("qty", 0) <= 0:
                raise ValidationError("bad qty")
