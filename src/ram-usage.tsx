import { Color, Icon, MenuBarExtra } from "@raycast/api";
import { execSync } from "child_process";
import { totalmem } from "os";

const namesArr = ["Pages wired down", "Anonymous pages", "Pages purgeable", "Pages occupied by compressor"];

function findPages(names: string[]) {
  const output = execSync("vm_stat", { encoding: "utf-8" });
  const outputArr: string[] = output.split("\n");
  const nums = names.map((name) => outputArr.find((item) => item.startsWith(name))?.split(":")[1]);
  return nums.map((num) => parseInt(num ?? "0"));
}

function usedGB() {
  const [wired, anonymous, purgeable, compressor] = findPages(namesArr);
  return ((anonymous - purgeable + wired + compressor) * 16) / Math.pow(2, 20);
}

function makePercent() {
  const totalUsedGB = usedGB();
  const totalMemGB = totalmem() / Math.pow(2, 30);
  return Math.round((totalUsedGB / totalMemGB) * 100);
}

const pressureColors: Record<number, Color> = {
  1: Color.Green,
  2: Color.Yellow,
  4: Color.Red,
};

function getMemoryPressure() {
  return parseInt(execSync("sysctl -n kern.memorystatus_vm_pressure_level", { encoding: "utf-8" }));
}

function getPressureColor() {
  const pressure = getMemoryPressure();
  return pressureColors[pressure] ?? Color.Purple;
}

export default function Command() {
  const percent = makePercent();
  const color = getPressureColor();
  return <MenuBarExtra icon={{ source: Icon.Dot, tintColor: color }} title={`${percent}%`} tooltip="RAM Usage" />;
}
