import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import routes from "./routes";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler";
import { requestLogger } from "./middlewares/logger";
import { apiRateLimiter } from "./middlewares/rateLimiter";
import { config } from "./config";

export const app = express();

app.use(helmet());
app.use(cors());
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.set("trust proxy", 1);
app.use(requestLogger);

if (config.env === "production") {
  app.use("/api/", apiRateLimiter);
}

app.use("/api", routes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
