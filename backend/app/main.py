
from contextlib import asynccontextmanager
from fastapi.middleware.cors import CORSMiddleware


from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.core.config import UPLOAD_DIR

from app.core.database import Base, engine

from app.api.routes import  (
    products , 
    categories , 
    units  , 
    auth , 
    roles , 
    users  , 
    customer_ledgers , 
    customers , 
    exchange_rates ,
    payments,
    product_units,
    purchase_items,
    purchases,
    sale_items,
    sales,
    stock_movements,
    suppliers,
    shifts,
    product_variants,
    stock,
    price_group_prices,
    price_groups,
    pos,
    price_list,
    inventory,
    dashboard,
    reports,
    settings,
    shop,
    online_orders,
    attendance,
)



@asynccontextmanager
async def lifespan(app: FastAPI):
    # Development only: create tables that do not already exist.
    Base.metadata.create_all(bind=engine)
    yield

app = FastAPI(
    title="Supermart POS API",
    description="API for managing supermarket sales and inventory",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
    ],
    # Phones on the shop Wi-Fi (e.g. staff scanning the attendance QR code)
    # open the app at this computer's local address, like http://192.168.1.20:5173
    allow_origin_regex=r"http://(127\.0\.0\.1|localhost|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}):\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(products.router) 
app.include_router(categories.router) 
app.include_router(units.router) 
app.include_router(roles.router)  
app.include_router(users.router) 
app.include_router(customer_ledgers.router) 
app.include_router(customers.router) 
app.include_router(exchange_rates.router) 
app.include_router(payments.router) 
app.include_router(product_units.router) 
app.include_router(purchase_items.router) 
app.include_router(purchases.router) 
app.include_router(sales.router) 
app.include_router(sale_items.router)  
app.include_router(stock_movements.router) 
app.include_router(shifts.router) 
app.include_router(suppliers.router) 
app.include_router(product_variants.router)
app.include_router(stock.router)
app.include_router(price_groups.router)
app.include_router(price_group_prices.router)
app.include_router(pos.router)
app.include_router(price_list.router)
app.include_router(inventory.router)
app.include_router(dashboard.router)
app.include_router(reports.router)
app.include_router(settings.router)
app.include_router(shop.router)
app.include_router(online_orders.router)
app.include_router(attendance.router)




# Product photos
(UPLOAD_DIR / "products").mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


@app.get("/")
def root():
    return {"message": "Welcome to Supermart POS API"}

