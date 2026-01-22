import { Registry, Counter, Histogram, Gauge } from "prom-client";

export class Metrics {
  private registry: Registry;

  public executionsTotal: Counter;
  public executionDuration: Histogram;
  public executionStatus: Counter;
  public queueSize: Gauge;
  public activeWorkers: Gauge;
  public apiRequestDuration: Histogram;
  public apiRequestTotal: Counter;

  constructor() {
    this.registry = new Registry();

    //execution metrics
    this.executionsTotal = new Counter({
      name: "executions_total",
      help: "Total number of code executions",
      labelNames: ["language", "status"],
      registers: [this.registry],
    });

    this.executionDuration = new Histogram({
      name: "execution_duration_ms",
      help: "Execution duration in milliseconds",
      labelNames: ["language"],
      buckets: [50, 100, 500, 1000, 5000, 10000],
      registers: [this.registry],
    });

    this.executionStatus = new Counter({
      name: "execution_status_total",
      help: "Execution status counts",
      labelNames: ["status"],
      registers: [this.registry],
    });

    this.queueSize = new Gauge({
      name: "queue_size",
      help: "Current queue size",
      registers: [this.registry],
    });

    this.activeWorkers = new Gauge({
      name: "active_workers",
      help: "Number of active workers",
      registers: [this.registry],
    });

    //API metrics
    this.apiRequestDuration = new Histogram({
      name: "api_request_duration_ms",
      help: "API request duration in milliseconds",
      labelNames: ["method", "route", "status"],
      buckets: [10, 50, 100, 500, 1000, 5000],
      registers: [this.registry],
    });

    this.apiRequestTotal = new Counter({
      name: "api_request_total",
      help: "Total number of API requests",
      labelNames: ["method", "route", "status"],
      registers: [this.registry],
    });
  }

  getRegistry(): Registry {
    return this.registry;
  }
}

export const metrics = new Metrics();
