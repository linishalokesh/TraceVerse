TAX = 0.1


def compute_total(items):
    subtotal = sum(item["price"] * item["qty"] for item in items)
    return round(subtotal * (1 + TAX), 2)


def apply_discount(total, rate):
    return round(total * (1 - rate), 2)
