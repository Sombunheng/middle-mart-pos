from pydantic import BaseModel , Field , ConfigDict


class categoryCreate(BaseModel):
    name_en : str = Field(min_length=1 , max_length=50)
    name_km : str = Field(min_length=1 , max_length=50)

class categoryUpdate(BaseModel): 
    name_en : str | None = Field(min_length=1 , default= None , max_length=50)
    name_km : str | None = Field(min_length=1 , default= None ,  max_length=50)

class categoryResponse(BaseModel):
    id : int
    name_en : str 
    name_km : str

    model_config = ConfigDict(from_attributes=True)

class categoryWithCounts(categoryResponse):
    product_count: int
    active_product_count: int
