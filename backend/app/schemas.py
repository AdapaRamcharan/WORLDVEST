from datetime import date
from pydantic import BaseModel, ConfigDict, Field, field_validator


class CountryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    iso3: str
    name: str
    region: str
    currency: str
    gdp_usd_bn: float
    gdp_growth_pct: float
    inflation_pct: float
    fdi_usd_bn: float
    exports_usd_bn: float
    imports_usd_bn: float
    is_demo: bool


class EconomicObservationCreate(BaseModel):
    iso3: str = Field(min_length=3, max_length=3)
    indicator_code: str = Field(min_length=1, max_length=80)
    label: str = Field(min_length=1, max_length=160)
    value: float
    unit: str = Field(min_length=1, max_length=80)
    year: int = Field(ge=1960, le=2100)
    source: str = Field(min_length=1, max_length=120)
    source_url: str | None = None

    @field_validator("iso3")
    @classmethod
    def uppercase_iso3(cls, value):
        return value.upper()


class InvestmentCreate(BaseModel):
    iso3: str = Field(min_length=3, max_length=3)
    year: int = Field(ge=1960, le=2100)
    flow: str
    value_usd: float = Field(ge=0)
    sector: str | None = None
    source: str = Field(min_length=1, max_length=120)
    source_url: str | None = None

    @field_validator("iso3")
    @classmethod
    def uppercase_iso3(cls, value):
        return value.upper()

    @field_validator("flow")
    @classmethod
    def valid_flow(cls, value):
        value = value.lower()
        if value not in {"inflow", "outflow"}:
            raise ValueError("flow must be inflow or outflow")
        return value


class TradeCreate(BaseModel):
    reporter_iso3: str = Field(min_length=3, max_length=3)
    partner_iso3: str | None = Field(default=None, min_length=3, max_length=3)
    year: int = Field(ge=1960, le=2100)
    flow: str
    commodity: str | None = None
    value_usd: float = Field(ge=0)
    source: str = Field(min_length=1, max_length=120)
    source_url: str | None = None

    @field_validator("reporter_iso3", "partner_iso3")
    @classmethod
    def uppercase_codes(cls, value):
        return value.upper() if value else value

    @field_validator("flow")
    @classmethod
    def valid_flow(cls, value):
        value = value.lower()
        if value not in {"import", "export"}:
            raise ValueError("flow must be import or export")
        return value


class FxRateOut(BaseModel):
    base: str
    quote: str
    rate: float
    rate_date: date
    source: str
