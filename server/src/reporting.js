function getReportRanges(selectedDate, currentDate = new Date().toISOString().slice(0, 10)) {
  const date = new Date(`${currentDate}T00:00:00.000Z`);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const previousMonthEnd = new Date(Date.UTC(year, month, 0));
  const previousMonthStart = new Date(Date.UTC(year, month - 1, 1));
  const format = (value) => value.toISOString().slice(0, 10);

  return {
    daily: { start: selectedDate, end: selectedDate },
    monthToDate: {
      start: format(new Date(Date.UTC(year, month, 1))),
      end: currentDate,
    },
    monthly: {
      start: format(previousMonthStart),
      end: format(previousMonthEnd),
    },
  };
}

module.exports = { getReportRanges };
