import { Router, type IRouter } from "express";
import healthRouter from "./health";
import voxbrandRouter from "./voxbrand";
import jarvisRouter from "./jarvis";
import authRouter from "./auth";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(jarvisRouter);
router.use(voxbrandRouter);

export default router;
