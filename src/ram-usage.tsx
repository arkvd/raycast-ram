import { MenuBarExtra } from "@raycast/api";
import { getProgressIcon } from "@raycast/utils";
import { execSync } from "child_process";
import { totalmem } from "os";

const namesArr = ["Pages wired down", "Anonymous pages", "Pages purgeable", "Pages occupied by compressor"];

function findPages(names: string[]) {
  const output = execSync("vm_stat", { encoding: "utf-8" });
  const outputArr = output.split("\n");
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
  return Math.floor((totalUsedGB / totalMemGB) * 100) / 100;
}

const pressureColors: Record<number, string> = {
  1: "#34C759",
  2: "#FFCC00",
  4: "#FF3B30",
};

function getMemoryPressure() {
  return parseInt(execSync("sysctl -n kern.memorystatus_vm_pressure_level", { encoding: "utf-8" }));
}

function getPressureColor() {
  const pressure = getMemoryPressure();
  return pressureColors[pressure] ?? "#AF52DE";
}

export default function Command() {
  const percent = makePercent();
  const color = getPressureColor();
  return <MenuBarExtra icon={getProgressIcon(percent, color)} tooltip="RAM Usage" />;
}
