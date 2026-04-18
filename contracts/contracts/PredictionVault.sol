// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/**
 * @title PredictionVault
 * @notice MVP prediction market for MiniPay. One question at a time.
 *         Admin sets the question with 2-4 outcomes, users stake cUSD on an outcome,
 *         admin resolves, winners split the full pot proportionally to their stake.
 *
 *         Hackathon simplifications:
 *         - Single active round at a time (no queue)
 *         - Admin-resolved (no oracle) — fine for demo
 *         - Winners split losers' stakes proportionally (pari-mutuel)
 *         - 5% protocol fee on each pot
 */
contract PredictionVault {
    IERC20 public immutable stablecoin; // cUSD
    address public admin;
    uint256 public feeBps = 500; // 5%

    enum RoundStatus { None, Open, Resolved }

    struct Round {
        string question;
        uint8 numOutcomes;
        uint8 winningOutcome;
        uint256 deadline;
        uint256 totalPot;
        RoundStatus status;
        mapping(uint8 => uint256) stakesByOutcome;
        mapping(address => mapping(uint8 => uint256)) userStakes;
        mapping(address => bool) claimed;
    }

    uint256 public currentRoundId;
    mapping(uint256 => Round) private rounds;

    event RoundCreated(uint256 indexed roundId, string question, uint8 numOutcomes, uint256 deadline);
    event Predicted(uint256 indexed roundId, address indexed user, uint8 outcome, uint256 amount);
    event RoundResolved(uint256 indexed roundId, uint8 winningOutcome);
    event Claimed(uint256 indexed roundId, address indexed user, uint256 payout);

    modifier onlyAdmin() {
        require(msg.sender == admin, "not admin");
        _;
    }

    constructor(address _stablecoin) {
        stablecoin = IERC20(_stablecoin);
        admin = msg.sender;
    }

    function createRound(string calldata question, uint8 numOutcomes, uint256 durationSeconds) external onlyAdmin {
        require(numOutcomes >= 2 && numOutcomes <= 4, "outcomes 2-4");
        require(
            rounds[currentRoundId].status != RoundStatus.Open,
            "prev round still open"
        );
        currentRoundId += 1;
        Round storage r = rounds[currentRoundId];
        r.question = question;
        r.numOutcomes = numOutcomes;
        r.deadline = block.timestamp + durationSeconds;
        r.status = RoundStatus.Open;
        emit RoundCreated(currentRoundId, question, numOutcomes, r.deadline);
    }

    function predict(uint256 roundId, uint8 outcome, uint256 amount) external {
        Round storage r = rounds[roundId];
        require(r.status == RoundStatus.Open, "not open");
        require(block.timestamp < r.deadline, "closed");
        require(outcome < r.numOutcomes, "bad outcome");
        require(amount > 0, "zero stake");

        bool ok = stablecoin.transferFrom(msg.sender, address(this), amount);
        require(ok, "transfer fail");

        r.stakesByOutcome[outcome] += amount;
        r.userStakes[msg.sender][outcome] += amount;
        r.totalPot += amount;

        emit Predicted(roundId, msg.sender, outcome, amount);
    }

    function resolve(uint256 roundId, uint8 winningOutcome) external onlyAdmin {
        Round storage r = rounds[roundId];
        require(r.status == RoundStatus.Open, "not open");
        require(winningOutcome < r.numOutcomes, "bad outcome");
        r.winningOutcome = winningOutcome;
        r.status = RoundStatus.Resolved;
        emit RoundResolved(roundId, winningOutcome);
    }

    function claim(uint256 roundId) external {
        Round storage r = rounds[roundId];
        require(r.status == RoundStatus.Resolved, "not resolved");
        require(!r.claimed[msg.sender], "already claimed");

        uint256 userWinningStake = r.userStakes[msg.sender][r.winningOutcome];
        require(userWinningStake > 0, "no winning stake");

        uint256 winningPool = r.stakesByOutcome[r.winningOutcome];
        uint256 fee = (r.totalPot * feeBps) / 10000;
        uint256 distributable = r.totalPot - fee;

        uint256 payout = (distributable * userWinningStake) / winningPool;

        r.claimed[msg.sender] = true;
        bool ok = stablecoin.transfer(msg.sender, payout);
        require(ok, "payout fail");
        emit Claimed(roundId, msg.sender, payout);
    }

    function withdrawFees(address to) external onlyAdmin {
        uint256 bal = stablecoin.balanceOf(address(this));
        require(bal > 0, "no fees");
        stablecoin.transfer(to, bal);
    }

    // ---- view helpers ----

    function getRound(uint256 roundId) external view returns (
        string memory question,
        uint8 numOutcomes,
        uint8 winningOutcome,
        uint256 deadline,
        uint256 totalPot,
        RoundStatus status
    ) {
        Round storage r = rounds[roundId];
        return (r.question, r.numOutcomes, r.winningOutcome, r.deadline, r.totalPot, r.status);
    }

    function getStakesByOutcome(uint256 roundId, uint8 outcome) external view returns (uint256) {
        return rounds[roundId].stakesByOutcome[outcome];
    }

    function getUserStake(uint256 roundId, address user, uint8 outcome) external view returns (uint256) {
        return rounds[roundId].userStakes[user][outcome];
    }

    function hasClaimed(uint256 roundId, address user) external view returns (bool) {
        return rounds[roundId].claimed[user];
    }
}
