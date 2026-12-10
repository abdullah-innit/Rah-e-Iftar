import { Router, type IRouter } from "express";
import healthRouter from "./health";
import iftarRouter from "./iftar";

const router: IRouter = Router();

router.use(healthRouter);
router.use(iftarRouter);

export default router;
