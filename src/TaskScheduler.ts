export type TaskStatus = "scheduled" | "cancelled" | "overdue";

export interface Task {
  id: string;
  title: string;
  runAt: Date;
  status: TaskStatus;
}

export interface TaskRepository {
  findById(id: string): Task | null;
  save(task: Task): Task;
  update(task: Task): Task;
  findAll(): Task[];
}

export interface Clock {
  now(): Date;
}

export interface NotificationService {
  notify(message: string): void;
}

export class TaskScheduler {
  constructor(
    private taskRepository: TaskRepository,
    private clock: Clock,
    private notificationService: NotificationService
  ) {}

  scheduleTask(task: Omit<Task, "status">, runAt: Date): Task {
    if (!task.title || task.title.trim() === "") {
      throw new Error("Task title is required");
    }

    if (runAt.getTime() <= this.clock.now().getTime()) {
      throw new Error("Cannot schedule task in the past");
    }

    const newTask: Task = {
      id: task.id,
      title: task.title,
      runAt,
      status: "scheduled"
    };

    this.taskRepository.save(newTask);
    this.notificationService.notify(`Task "${newTask.title}" scheduled`);

    return newTask;
  }

  cancelTask(taskId: string): Task {
    const task = this.taskRepository.findById(taskId);

    if (!task) {
      throw new Error("Task not found");
    }

    if (task.status === "cancelled") {
      throw new Error("Task is already cancelled");
    }

    task.status = "cancelled";
    this.taskRepository.update(task);
    this.notificationService.notify(`Task "${task.title}" cancelled`);

    return task;
  }

  getOverdueTasks(): Task[] {
    const now = this.clock.now();

    return this.taskRepository
      .findAll()
      .filter(task => {
        return task.status === "scheduled" && task.runAt.getTime() < now.getTime();
      })
      .map(task => ({
        ...task,
        status: "overdue"
      }));
  }

  reschedule(taskId: string, newTime: Date): Task {
    const task = this.taskRepository.findById(taskId);

    if (!task) {
      throw new Error("Task not found");
    }

    if (task.status === "cancelled") {
      throw new Error("Cannot reschedule cancelled task");
    }

    if (newTime.getTime() <= this.clock.now().getTime()) {
      throw new Error("Cannot reschedule task to the past");
    }

    task.runAt = newTime;
    task.status = "scheduled";

    this.taskRepository.update(task);
    this.notificationService.notify(`Task "${task.title}" rescheduled`);

    return task;
  }

  getTasksByStatus(status: TaskStatus): Task[] {
    return this.taskRepository
      .findAll()
      .filter(task => task.status === status);
  }
}