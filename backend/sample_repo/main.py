from shop.services.orders import OrderService
from shop.db.repo import OrderRepository


def main():
    order = OrderService(OrderRepository()).place(1, [{"price": 20, "qty": 1}])
    print(order)


if __name__ == "__main__":
    main()
