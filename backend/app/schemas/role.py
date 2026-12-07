from datetime import datetime

from pydantic import BaseModel , Field , ConfigDict
from decimal import Decimal

class roleCreate(BaseModel):
    name : str = Field(min_length=1 , max_length=50)

class roleUpdate(BaseModel):
    name : str | None = Field (min_length=1 , default= None , max_length=50)

class roleResponse(BaseModel):
    id : int
    name : str
    effective_permissions : list[str] = []

    model_config = ConfigDict(from_attributes=True)


    