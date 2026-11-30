const INT_FORMATTER = new Intl.NumberFormat("en-US", {
	maximumFractionDigits: 0,
});

const USD_FORMATTER = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
});

const USD_SUBCENT_FORMATTER = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	minimumFractionDigits: 4,
	maximumFractionDigits: 4,
});

export function formatTokenCount(value: number): string {
	if (!Number.isFinite(value) || value <= 0) return "0";
	return INT_FORMATTER.format(Math.round(value));
}

export function formatUsdCost(value: number): string {
	if (!Number.isFinite(value) || value <= 0) return "$0.00";
	if (value < 0.01) return USD_SUBCENT_FORMATTER.format(value);
	return USD_FORMATTER.format(value);
}

const MONTH_NAMES = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
] as const;

export function formatChartDateLabel(isoDate: string): string {
	const parts = isoDate.split("-");
	if (parts.length !== 3) return isoDate;
	const monthIdx = Number(parts[1]) - 1;
	const day = Number(parts[2]);
	const month = MONTH_NAMES[monthIdx];
	if (!month || !Number.isFinite(day)) return isoDate;
	return `${month} ${day}`;
}
