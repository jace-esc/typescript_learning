# Given 3 tasks in task queue and 3 tasks in micro

- Event loop will send Task 1 and 2 from Microtask queue to call-stack, let's say that Task 2 creates Task 4(also Micro)
- Task 4 will go to the Microtask Queue
- Task 2 micro finishes
- Task 3 micro creates task 5 micro
- Cycle continues, 3 tasks are stuck in task queue
- Microtask queue must be clear for task queue tasks to run