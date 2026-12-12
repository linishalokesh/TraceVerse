from shop.services.orders import OrderService
from shop.db.repo import OrderRepository


def test_place():
    service = OrderService(OrderRepository())
    assert service.place(1, [{"price": 10, "qty": 1}]).total == 11
