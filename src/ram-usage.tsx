import { Clipboard, MenuBarExtra } from "@raycast/api";
import { getProgressIcon } from "@raycast/utils";
import { execSync } from "child_process";
import { totalmem } from "os";

// Memory usage calculation based on vm_stat output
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

function calculateFraction() {
  const totalUsedGB = usedGB();
  const totalMemGB = totalmem() / Math.pow(2, 30);
  return Math.floor((totalUsedGB / totalMemGB) * 100) / 100;
}

// Memory pressure levels: 1 (Normal), 2 (Warning), 4 (Critical)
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

// Display processes that are over 50000kb
function getProcesses() {
  const output = execSync("ps -axm -o rss,comm", { encoding: "utf-8" });
  const outputArr = output.split("\n");
  const [, ...allProcesses] = outputArr;
  const splitEachProcesses = allProcesses.map((proc) => {
    const trimmed = proc.trim();
    const space = trimmed.indexOf(" ");
    const kilobyte = parseInt(trimmed.slice(0, space));
    const rest = trimmed.slice(space + 1);
    const processName = rest.split("/").pop();
    return {
      kb: kilobyte,
      name: processName,
      path: rest,
    };
  });
  return splitEachProcesses.filter((proc) => proc.kb > 15000);
}

function getAppName(path: string | undefined) {
  const pattern = /\/([^/]+)\.app(?:\/|$)/;
  const matches = path?.match(pattern)?.at(1) ?? path?.split("/").pop();
  return matches;
}

type Items = {
  kb: number;
  name: string | undefined;
  path: string;
};

function groupByApp(list: Items[]) {
  const apps = new Map<string, Array<Items>>();
  list.forEach((item) => {
    const appName = getAppName(item.path) ?? "undefined";
    if (!apps.get(appName)) apps.set(appName, []);
    apps.get(appName)?.push(item);
  });
  return apps;
}
const allOfThem = getProcesses();
console.log(groupByApp(allOfThem));

export default function Command() {
  const fraction = calculateFraction();
  const color = getPressureColor();
  const processes = getProcesses();

  return (
    <MenuBarExtra icon={getProgressIcon(fraction, color)} tooltip={`${Math.round(fraction * 100)}%`}>
      <MenuBarExtra.Item title={`RAM Usage: ${Math.round(fraction * 100)}%`} />
      {processes.map((proc, index) => {
        return (
          <MenuBarExtra.Item
            key={index}
            // title={proc.name ?? "Something went wrong"}
            title={getAppName(proc.path) ?? "Something went wrong"}
            subtitle={`${Math.round(proc.kb / 1024)}MB`}
            onAction={async () => {
              await Clipboard.copy(proc.name ?? "Something went wrong");
            }}
          />
        );
      })}
    </MenuBarExtra>
  );
}
