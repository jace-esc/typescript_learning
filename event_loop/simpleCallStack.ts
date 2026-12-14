console.log("Start"); // Global Execution Context runs

function run() {
    console.log("Run"); 
}

run(); // Execution context - run()

// Once run() is done, execution context - run() is popped off the stack
console.log("End");