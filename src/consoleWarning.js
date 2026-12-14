// Facebook/Google-un etdiyi kimi: kimsə "bunu console-a yapışdır" deyə aldatsa,
// bu xəbərdarlıq onu bir anlığa saxlaya bilər. Texniki qoruma deyil, sosial mühəndisliyə qarşı xəbərdarlıqdır.
export function warnConsole() {
  if (typeof console === "undefined" || !console.log) return;
  const big = "font-size:46px;font-weight:800;color:#d92d20;-webkit-text-stroke:1px #7a1a12;";
  const normal = "font-size:16px;color:#162136;";
  console.log("%cSTOP!", big);
  console.log(
    "%cIf someone told you to paste code here, DO NOT PASTE IT.\n" +
      "This is a way to steal your DevUp account (coins, personal data). " +
      "The DevUp team will never ask you to type anything here.",
    normal,
  );
}
