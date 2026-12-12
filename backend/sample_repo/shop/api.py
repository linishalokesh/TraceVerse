from fastapi import FastAPI, HTTPException


from shop.services.orders import OrderService
from shop.services import payments
from shop.db.repo import OrderRepository

app = FastAPI()
service = OrderService(OrderRepository())


@app.post("/orders")
def create_order(payload: dict):
    if not payload.get("items"):
        raise HTTPException(status_code=400, detail="no items")
    order = service.place(payload["user_id"], payload["items"])
    return {"id": order.id, "total": order.total}


@app.get("/orders/{order_id}")
def get_order(order_id: int):
    order = service.find(order_id)
    if order is None:
        raise HTTPException(status_code=404)
    return order


@app.post("/orders/{order_id}/pay")
def pay(order_id: int, method: str = "card"):
    order = service.find(order_id)
    handler = getattr(payments, f"pay_{method}")
    return handler(order)
