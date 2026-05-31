import {
  Task,
  TaskRepository,
  Clock,
  NotificationService,
  TaskScheduler
} from "../src/TaskScheduler";

describe("TaskScheduler", () => {
  let tasks: Task[];
  let repository: jest.Mocked<TaskRepository>;
  let clock: jest.Mocked<Clock>;
  let notificationService: jest.Mocked<NotificationService>;
  let scheduler: TaskScheduler;

  const now = new Date("2026-05-20T10:00:00");

  beforeEach(() => {
    tasks = [];

    repository = {
      findById: jest.fn((id: string) => tasks.find(task => task.id === id) || null),
      save: jest.fn((task: Task) => {
        tasks.push(task);
        return task;
      }),
      update: jest.fn((updatedTask: Task) => {
        tasks = tasks.map(task => task.id === updatedTask.id ? updatedTask : task);
        return updatedTask;
      }),
      findAll: jest.fn(() => tasks)
    };

    clock = {
      now: jest.fn(() => now)
    };

    notificationService = {
      notify: jest.fn()
    };

    scheduler = new TaskScheduler(repository, clock, notificationService);
  });

  describe("scheduleTask", () => {
    test("should schedule task successfully", () => {
      const runAt = new Date("2026-05-21T10:00:00");

      const result = scheduler.scheduleTask(
        { id: "1", title: "Prepare report", runAt },
        runAt
      );

      expect(result.status).toBe("scheduled");
      expect(result.title).toBe("Prepare report");
      expect(repository.save).toHaveBeenCalledTimes(1);
    });

    test("should save scheduled task to repository", () => {
      const runAt = new Date("2026-05-21T10:00:00");

      scheduler.scheduleTask({ id: "1", title: "Task", runAt }, runAt);

      expect(tasks).toHaveLength(1);
      expect(tasks[0].id).toBe("1");
    });

    test("should send notification after scheduling", () => {
      const runAt = new Date("2026-05-21T10:00:00");

      scheduler.scheduleTask({ id: "1", title: "Task", runAt }, runAt);

      expect(notificationService.notify).toHaveBeenCalledWith(
        'Task "Task" scheduled'
      );
    });

    test("should throw error when task title is empty", () => {
      const runAt = new Date("2026-05-21T10:00:00");

      expect(() =>
        scheduler.scheduleTask({ id: "1", title: "", runAt }, runAt)
      ).toThrow("Task title is required");
    });

    test("should throw error when task title contains only spaces", () => {
      const runAt = new Date("2026-05-21T10:00:00");

      expect(() =>
        scheduler.scheduleTask({ id: "1", title: "   ", runAt }, runAt)
      ).toThrow("Task title is required");
    });

    test("should throw error when scheduling task in the past", () => {
      const runAt = new Date("2026-05-19T10:00:00");

      expect(() =>
        scheduler.scheduleTask({ id: "1", title: "Old task", runAt }, runAt)
      ).toThrow("Cannot schedule task in the past");
    });

    test("should throw error when scheduling task for current time", () => {
      const runAt = new Date("2026-05-20T10:00:00");

      expect(() =>
        scheduler.scheduleTask({ id: "1", title: "Now task", runAt }, runAt)
      ).toThrow("Cannot schedule task in the past");
    });
  });

  describe("cancelTask", () => {
    test("should cancel scheduled task", () => {
      tasks.push({
        id: "1",
        title: "Task",
        runAt: new Date("2026-05-21T10:00:00"),
        status: "scheduled"
      });

      const result = scheduler.cancelTask("1");

      expect(result.status).toBe("cancelled");
      expect(repository.update).toHaveBeenCalledTimes(1);
    });

    test("should send notification after cancelling task", () => {
      tasks.push({
        id: "1",
        title: "Task",
        runAt: new Date("2026-05-21T10:00:00"),
        status: "scheduled"
      });

      scheduler.cancelTask("1");

      expect(notificationService.notify).toHaveBeenCalledWith(
        'Task "Task" cancelled'
      );
    });

    test("should throw error when cancelling non-existing task", () => {
      expect(() => scheduler.cancelTask("999")).toThrow("Task not found");
    });

    test("should throw error when task is already cancelled", () => {
      tasks.push({
        id: "1",
        title: "Task",
        runAt: new Date("2026-05-21T10:00:00"),
        status: "cancelled"
      });

      expect(() => scheduler.cancelTask("1")).toThrow(
        "Task is already cancelled"
      );
    });
  });

  describe("getOverdueTasks", () => {
    test("should return overdue scheduled tasks", () => {
      tasks.push({
        id: "1",
        title: "Old task",
        runAt: new Date("2026-05-19T10:00:00"),
        status: "scheduled"
      });

      const result = scheduler.getOverdueTasks();

      expect(result).toHaveLength(1);
      expect(result[0].status).toBe("overdue");
    });

    test("should not return future scheduled tasks as overdue", () => {
      tasks.push({
        id: "1",
        title: "Future task",
        runAt: new Date("2026-05-21T10:00:00"),
        status: "scheduled"
      });

      const result = scheduler.getOverdueTasks();

      expect(result).toHaveLength(0);
    });

    test("should not return cancelled tasks as overdue", () => {
      tasks.push({
        id: "1",
        title: "Cancelled old task",
        runAt: new Date("2026-05-19T10:00:00"),
        status: "cancelled"
      });

      const result = scheduler.getOverdueTasks();

      expect(result).toHaveLength(0);
    });

    test("should return empty list when there are no tasks", () => {
      const result = scheduler.getOverdueTasks();

      expect(result).toEqual([]);
    });

    test("should return multiple overdue tasks", () => {
      tasks.push(
        {
          id: "1",
          title: "Old task 1",
          runAt: new Date("2026-05-18T10:00:00"),
          status: "scheduled"
        },
        {
          id: "2",
          title: "Old task 2",
          runAt: new Date("2026-05-19T10:00:00"),
          status: "scheduled"
        }
      );

      const result = scheduler.getOverdueTasks();

      expect(result).toHaveLength(2);
    });
  });

  describe("reschedule", () => {
    test("should reschedule existing task", () => {
      tasks.push({
        id: "1",
        title: "Task",
        runAt: new Date("2026-05-21T10:00:00"),
        status: "scheduled"
      });

      const newTime = new Date("2026-05-22T10:00:00");
      const result = scheduler.reschedule("1", newTime);

      expect(result.runAt).toBe(newTime);
      expect(repository.update).toHaveBeenCalledTimes(1);
    });

    test("should send notification after rescheduling", () => {
      tasks.push({
        id: "1",
        title: "Task",
        runAt: new Date("2026-05-21T10:00:00"),
        status: "scheduled"
      });

      const newTime = new Date("2026-05-22T10:00:00");
      scheduler.reschedule("1", newTime);

      expect(notificationService.notify).toHaveBeenCalledWith(
        'Task "Task" rescheduled'
      );
    });

    test("should throw error when rescheduling non-existing task", () => {
      const newTime = new Date("2026-05-22T10:00:00");

      expect(() => scheduler.reschedule("999", newTime)).toThrow(
        "Task not found"
      );
    });

    test("should throw error when rescheduling cancelled task", () => {
      tasks.push({
        id: "1",
        title: "Task",
        runAt: new Date("2026-05-21T10:00:00"),
        status: "cancelled"
      });

      const newTime = new Date("2026-05-22T10:00:00");

      expect(() => scheduler.reschedule("1", newTime)).toThrow(
        "Cannot reschedule cancelled task"
      );
    });

    test("should throw error when rescheduling to the past", () => {
      tasks.push({
        id: "1",
        title: "Task",
        runAt: new Date("2026-05-21T10:00:00"),
        status: "scheduled"
      });

      const newTime = new Date("2026-05-19T10:00:00");

      expect(() => scheduler.reschedule("1", newTime)).toThrow(
        "Cannot reschedule task to the past"
      );
    });
  });

  describe("getTasksByStatus", () => {
    test("should return only scheduled tasks", () => {
      tasks.push(
        {
          id: "1",
          title: "Task 1",
          runAt: new Date("2026-05-21T10:00:00"),
          status: "scheduled"
        },
        {
          id: "2",
          title: "Task 2",
          runAt: new Date("2026-05-21T10:00:00"),
          status: "cancelled"
        }
      );

      const result = scheduler.getTasksByStatus("scheduled");

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("1");
    });

    test("should return only cancelled tasks", () => {
      tasks.push(
        {
          id: "1",
          title: "Task 1",
          runAt: new Date("2026-05-21T10:00:00"),
          status: "scheduled"
        },
        {
          id: "2",
          title: "Task 2",
          runAt: new Date("2026-05-21T10:00:00"),
          status: "cancelled"
        }
      );

      const result = scheduler.getTasksByStatus("cancelled");

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("2");
    });

    test("should return empty list when no tasks match status", () => {
      tasks.push({
        id: "1",
        title: "Task 1",
        runAt: new Date("2026-05-21T10:00:00"),
        status: "scheduled"
      });

      const result = scheduler.getTasksByStatus("cancelled");

      expect(result).toEqual([]);
    });
  });
})