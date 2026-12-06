"use client";

import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

const chartConfig = {
  count: { label: "Count" },
} satisfies ChartConfig;

/** "D00 longitudinal" -> "D00", "confirmed" -> "Confirmed" */
function shortenLabel(key: string): string {
  if (/^D\d/.test(key)) return key.split(" ")[0];
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export function BreakdownChart({
  title,
  description,
  icon,
  data,
  orderedKeys,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  data: Record<string, number>;
  orderedKeys?: string[];
}) {
  const total = Object.values(data).reduce((a, b) => a + b, 0);
  const entries: [string, number][] = orderedKeys
    ? orderedKeys.map((k) => [k, data[k] ?? 0])
    : Object.entries(data).sort((a, b) => b[1] - a[1]);

  const chartData = entries.map(([key, value]) => ({
    name: shortenLabel(key),
    fullName: key,
    count: value,
    fill: "var(--brand)",
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {icon}
          {title}
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No data yet.
          </p>
        ) : (
          <ChartContainer config={chartConfig} className="h-[240px] w-full">
            <BarChart
              accessibilityLayer
              data={chartData}
              margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            >
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="name"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                interval={0}
                tick={{ fontSize: 11 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={36}
                allowDecimals={false}
                tick={{ fontSize: 11 }}
              />
              <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
              <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={56}>
                {chartData.map((entry, i) => (
                  <Cell key={i} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
