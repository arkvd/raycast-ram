import { MenuBarExtra } from "@raycast/api";
import { getProgressIcon } from "@raycast/utils";
import { execSync } from "child_process";
import { totalmem } from "os";

// Memory usage calculation based on vm_stat output
const namesArr = ["Pages wired down", "Anonymous pages", "Pages purgeable", "Pages occupied by compressor"];
const getVMStats = execSync("vm_stat", { encoding: "utf-8" });
const MIN_APP_KB = 10 * 1024;

function getStats() {
  return getVMStats.split("\n");
}

function findPages(names: string[]) {
  const outputArr = getStats();
  const nums = names.map((name) => outputArr.find((item) => item.startsWith(name))?.split(":")[1]);
  return nums.map((num) => parseInt(num ?? "0"));
}

function getPageByte() {
  const pages = getStats();
  const pageName = pages[0];
  const pageNumber: string | undefined = pageName?.match(/\d+/)?.at(0);
  return parseInt(pageNumber ?? "0");
}

function usedGB() {
  const [wired, anonymous, purgeable, compressor] = findPages(namesArr);
  const pageByte = getPageByte();
  return ((anonymous - purgeable + wired + compressor) * pageByte) / Math.pow(2, 30);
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
  return splitEachProcesses;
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

type AppGroup = {
  name: string;
  totalKB: number;
  processes: Items[];
};

function getTotalByApp(list: Map<string, Array<Items>>) {
  const box: AppGroup[] = [];
  for (const [key, value] of list.entries()) {
    const totalKB = value.map((item) => item.kb).reduce((acc, curr) => acc + curr, 0);
    if (totalKB > MIN_APP_KB) {
      box.push({ name: key, totalKB: totalKB, processes: value });
    }
  }
  return box;
}

function sortByAppKB(apps: AppGroup[]) {
  return apps.sort((a, b) => b.totalKB - a.totalKB);
}

export default function Command() {
  const fraction = calculateFraction();
  const color = getPressureColor();
  const processes = getProcesses();
  const appGroup = groupByApp(processes);
  const appTotal = getTotalByApp(appGroup);
  const sortedApps = sortByAppKB(appTotal);
  return (
    <MenuBarExtra icon={getProgressIcon(fraction, color)} tooltip={`${Math.round(fraction * 100)}%`}>
      <MenuBarExtra.Item title={`RAM Usage: ${Math.round(fraction * 100)}%`} />
      {sortedApps.map((app, index) => {
        return (
          <MenuBarExtra.Submenu title={`${app.name} - ${Math.round(app.totalKB / 1024)}MB`} key={index}>
            {app.processes.map((a, index) => {
              return <MenuBarExtra.Item title={`${a.name} - ${Math.round(a.kb / 1024)}MB`} key={index} />;
            })}
          </MenuBarExtra.Submenu>
        );
      })}
    </MenuBarExtra>
  );
}
