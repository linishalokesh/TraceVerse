def pay_card(order):
    return {"ok": True, "via": "card", "order": order.id}


def pay_upi(order):
    return {"ok": True, "via": "upi", "order": order.id}
