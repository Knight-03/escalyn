const axios = require('axios');

class ErrorTracker {
    constructor(config = {}, apiConfig) {
        this.apiUrl = apiConfig.apiUrl;
        this.serviceId = apiConfig.service;
        this.token = apiConfig.token;
        this.development = apiConfig.development || false;
        this.log = apiConfig.log ? apiConfig.log : console.log;
        this.applicationName = config.applicationName || 'My Node App';
        this.repoName = config.repoName || null;
        this.defaultBranch = config.defaultBranch || 'main';
        this.environment = config.environment || 'production';
        this.vcs = config.vcs || apiConfig.vcs || null;
        this.rootDir = process.cwd() || '/';
        if (!this.repoName) {
            throw new Error('Backend Repo name is required');
        } if (!this.defaultBranch) {
            throw new Error('Default branch is required');
        }
        this.init();
    }

    // Method to send error data to the tracking server
    async sendError(errorData) {
        try {
            if (this.apiUrl && this.development == false) {
                const options = this.token
                    ? { headers: { Authorization: `Bearer ${this.token}` } }
                    : {};

                return axios.post(
                    `${this.apiUrl}/report-error`,
                    {
                        application: this.applicationName,
                        repoName: this.repoName,
                        defaultBranch: this.defaultBranch,
                        environment: this.environment,
                        service: this.serviceId,
                        error: errorData,
                        timestamp: new Date().toISOString(),
                        vcs: this.vcs
                    },
                    options
                );
            }
        } catch (err) {
            this.logger("Failed to report error", 'error');
        }
    }

    errTrackerMiddleware() {
        return (err, req, res, next) => {
            // Log the error
            this.logger(err, 'error');

            // Capture Unhandled Promise Rejections and Uncaught Exceptions
            if (!this.development) {

                // Capture Unhandled Rejections
                process.on('unhandledRejection', (reason, promise) => {
                    this.logger(reason, 'unhandledRejection');
                    if (!this.development) {
                        this.sendError({
                            type: 'UnhandledRejection',
                            message: reason instanceof Error ? reason.message || 'Unknown error' : String(reason),
                            stack: reason instanceof Error ? reason.stack : null,
                            root: this.rootDir
                        }).catch((error) => {
                            this.logger('Failed to report unhandled rejection: ' + error.message, 'error');
                        });
                    }
                });

                // Capture Uncaught Exceptions
                process.on('uncaughtException', (error) => {
                    this.logger(error, 'uncaughtException');
                    if (!this.development) {
                        this.sendError({
                            type: 'UncaughtException',
                            message: error?.message || 'Unknown error',
                            stack: error.stack,
                            root: this.rootDir
                        }).catch((err) => {
                            this.logger('Failed to report uncaught exception: ' + err.message, 'error');
                        });
                    }
                });
                this.logger('Error reported successfully.', 'info');
                res.status(500).json({ error: 'Internal Server Error' });
            }
            next()
        };
    }
    // Method to capture uncaught exceptions
    captureUncaughtException() {
        process.on('uncaughtException', (err) => {
            this.logger(err, 'uncaughtException');
            if (!this.development) {
                this.sendError({
                    type: 'UncaughtException',
                    message: err?.message || 'Unknown error',
                    stack: err.stack,
                    root: this.rootDir
                });

                this.logger('Error reported successfully.', 'info');
            }
        });
    }

    // Method to capture unhandled promise rejections
    captureUnhandledRejection() {
        process.on('unhandledRejection', (reason, promise) => {
            this.logger(reason, 'unhandledRejection');
            if (!this.development) {
                this.sendError({
                    type: 'UnhandledRejection',
                    message: reason instanceof Error ? reason?.message ? reason.message : 'Unknown error' : String(reason),
                    stack: reason instanceof Error ? reason.stack : null,
                    root: this.rootDir
                });

                this.logger('Error reported successfully.', 'info');
            }
        });
    }

    // Initialize the error tracking
    async init() {
        this.logger('Initializing Error Tracker...', 'info');
        this.captureUncaughtException();
        this.captureUnhandledRejection();
        this.logger(process.cwd(), 'info');
    }

    logger(message, level = 'error') {
        if (this.log) {
            this.log(level, message);
        } else {
            console.log(level, message);
        }
    }
}


module.exports = { ErrorTracker };