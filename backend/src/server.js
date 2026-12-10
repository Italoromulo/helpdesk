import 'dotenv/config';
import { createApp } from './app.js';
import { startSlaScheduler } from './jobs/slaScheduler.js';

const port = Number(process.env.PORT) || 3001;
const app = createApp();

app.listen(port, () => {
  console.log(`SupportDesk API listening on port ${port}`);
  startSlaScheduler();
});
