function configureDateParser(pgTypes) {
  pgTypes.setTypeParser(pgTypes.builtins.DATE, (date) => date);
}

module.exports = configureDateParser;
