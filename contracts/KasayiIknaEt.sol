// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract KasayiIknaEt {
    address public owner;
    address public aiAgent;
    uint256 public constant ATTEMPT_FEE = 0.1 ether; // 0.1 MON

    bool public isSolved;
    address public winner;
    uint256 public attemptCount;
    uint256 public roundId = 1;

    event AttemptSubmitted(
        uint256 indexed roundId,
        uint256 indexed attemptId,
        address indexed player,
        string message,
        uint256 newPool
    );

    event PrizeReleased(
        uint256 indexed roundId,
        address indexed winner,
        uint256 amount,
        uint256 winningAttemptId
    );

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    modifier onlyAgent() {
        require(msg.sender == aiAgent, "Only AI agent");
        _;
    }

    constructor(address _aiAgent) payable {
        require(_aiAgent != address(0), "Invalid agent");
        owner = msg.sender;
        aiAgent = _aiAgent;
    }

    function submitAttempt(string calldata message) external payable {
        require(!isSolved, "Kasa zaten acildi!");
        require(msg.value >= ATTEMPT_FEE, "En az 0.1 MON gerekli");
        uint256 len = bytes(message).length;
        require(len > 0 && len <= 200, "Mesaj 1-200 karakter olmali");

        attemptCount++;
        emit AttemptSubmitted(roundId, attemptCount, msg.sender, message, address(this).balance);
    }

    // AI ikna oldugunda backend bu fonksiyonu cagirir; sadece ILK kazanan odulu alir
    function releasePrize(address payable _winner, uint256 _winningAttemptId) external onlyAgent {
        require(!isSolved, "Odul coktan dagitildi!");
        require(_winner != address(0), "Invalid winner");
        isSolved = true;
        winner = _winner;

        uint256 prize = address(this).balance;
        (bool ok, ) = _winner.call{value: prize}("");
        require(ok, "Transfer basarisiz");

        emit PrizeReleased(roundId, _winner, prize, _winningAttemptId);
    }

    // Yeni tur baslatmak icin (ornegin test sonrasi oylama icin sifirlama)
    function resetRound() external payable onlyOwner {
        isSolved = false;
        winner = address(0);
        attemptCount = 0;
        roundId++;
    }

    receive() external payable {}
}
