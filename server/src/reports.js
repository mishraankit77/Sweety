// Report maths — pure functions, shared by the reports route and the tests.
// average is rounded to 1 decimal place. Empty input returns nulls and
// count 0, so the client can show its friendly empty state.

function summarize(values) {
  if (!values || values.length === 0) {
    return { count: 0, highest: null, lowest: null, average: null };
  }
  const highest = Math.max(...values);
  const lowest = Math.min(...values);
  const average = Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
  return { count: values.length, highest, lowest, average };
}

module.exports = { summarize };
