// Facebook/Google-un etdiyi kimi: kimsə "bunu console-a yapışdır" deyə aldatsa,
// bu xəbərdarlıq onu bir anlığa saxlaya bilər. Texniki qoruma deyil, sosial mühəndisliyə qarşı xəbərdarlıqdır.
export function warnConsole() {
  if (typeof console === "undefined" || !console.log) return;
  const big = "font-size:46px;font-weight:800;color:#d92d20;-webkit-text-stroke:1px #7a1a12;";
  const normal = "font-size:16px;color:#162136;";
  console.log("%cDAYAN!", big);
  console.log(
    "%cBuraya kimsə sənə göndərdiyi bir kodu yapışdırmağın istənilibsə, YAPIŞDIRMA.\n" +
      "Bu, sənin DevUp hesabını (coin, şəxsi məlumat) oğurlamağın bir yoludur. " +
      "DevUp komandası səndən heç vaxt burada bir şey yazmağını xahiş etməz.",
    normal,
  );
}
