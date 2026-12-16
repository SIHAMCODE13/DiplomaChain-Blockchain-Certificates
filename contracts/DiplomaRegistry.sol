// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title DiplomaRegistry
 * @notice Registre de diplômes ancrés sur la blockchain (hash SHA-256 uniquement).
 * @dev Projet Technologie Blockchain - ENSA Fès
 *      Réalisé par Siham TALBI et Ferdaws MASROUR.
 *
 *      Aucune donnée personnelle en clair : seul le hash du PDF, l'adresse
 *      de l'étudiant (pseudonyme) et une URI off-chain (chiffrée / protégée)
 *      sont stockés.
 */
contract DiplomaRegistry is Ownable {
    // ---------------------------------------------------------------
    //  Types
    // ---------------------------------------------------------------
    enum RevocationReason { None, Error, Fraud, Plagiarism }
    enum Status { NotFound, Valid, Revoked, HashMismatch }

    struct Diploma {
        bytes32 diplomaHash;      // SHA-256 du PDF
        address issuer;           // institution émettrice
        address student;          // destinataire
        uint64 issuedAt;          // timestamp d'émission
        uint64 revokedAt;         // 0 si non révoqué
        RevocationReason reason;  // motif de révocation
        string metadataURI;       // pointeur off-chain (IPFS / serveur)
    }

    // ---------------------------------------------------------------
    //  Stockage
    // ---------------------------------------------------------------
    uint256 public constant MAX_BATCH = 50;

    uint256 public totalDiplomas;
    mapping(uint256 => Diploma) private _diplomas;
    mapping(bytes32 => uint256) public hashToId;          // anti-doublon
    mapping(address => bool) public isIssuer;             // liste blanche
    mapping(address => uint256[]) private _studentDiplomas;

    // ---------------------------------------------------------------
    //  Événements (F5)
    // ---------------------------------------------------------------
    event IssuerAdded(address indexed issuer);
    event IssuerRemoved(address indexed issuer);
    event IssuerRotated(address indexed oldIssuer, address indexed newIssuer);
    event Issued(
        uint256 indexed diplomaId,
        address indexed issuer,
        address indexed student,
        bytes32 diplomaHash,
        string metadataURI
    );
    event Revoked(
        uint256 indexed diplomaId,
        address indexed by,
        RevocationReason reason
    );

    // ---------------------------------------------------------------
    //  Erreurs personnalisées (moins chères en gas que les require string)
    // ---------------------------------------------------------------
    error NotIssuer();
    error NotAllowedToRevoke();
    error ZeroAddress();
    error EmptyHash();
    error AlreadyIssued(uint256 existingId);
    error UnknownDiploma();
    error AlreadyRevoked();
    error InvalidReason();
    error AlreadyIssuer();
    error NotAnIssuer();
    error BadBatch();

    modifier onlyIssuer() {
        if (!isIssuer[msg.sender]) revert NotIssuer();
        _;
    }

    constructor(address initialOwner) Ownable(initialOwner) {}

    // ---------------------------------------------------------------
    //  Administration des émetteurs (rôle Administrateur)
    // ---------------------------------------------------------------
    function addIssuer(address issuer) external onlyOwner {
        if (issuer == address(0)) revert ZeroAddress();
        if (isIssuer[issuer]) revert AlreadyIssuer();
        isIssuer[issuer] = true;
        emit IssuerAdded(issuer);
    }

    function removeIssuer(address issuer) external onlyOwner {
        if (!isIssuer[issuer]) revert NotAnIssuer();
        isIssuer[issuer] = false;
        emit IssuerRemoved(issuer);
    }

    /// @notice Rotation de clé : l'ancienne adresse perd ses droits, la nouvelle les reçoit.
    function rotateIssuer(address oldIssuer, address newIssuer) external onlyOwner {
        if (newIssuer == address(0)) revert ZeroAddress();
        if (!isIssuer[oldIssuer]) revert NotAnIssuer();
        if (isIssuer[newIssuer]) revert AlreadyIssuer();
        isIssuer[oldIssuer] = false;
        isIssuer[newIssuer] = true;
        emit IssuerRotated(oldIssuer, newIssuer);
    }

    // ---------------------------------------------------------------
    //  F1 : émission
    // ---------------------------------------------------------------
    function issueDiploma(
        address student,
        bytes32 diplomaHash,
        string calldata metadataURI
    ) external onlyIssuer returns (uint256 id) {
        id = _issue(student, diplomaHash, metadataURI);
    }

    /// @notice F4 : émission par lot, limitée à MAX_BATCH pour éviter de dépasser le gas limit.
    function issueBatch(
        address[] calldata students,
        bytes32[] calldata hashes,
        string[] calldata uris
    ) external onlyIssuer returns (uint256[] memory ids) {
        uint256 n = students.length;
        if (n == 0 || n > MAX_BATCH || n != hashes.length || n != uris.length) revert BadBatch();
        ids = new uint256[](n);
        for (uint256 i = 0; i < n; i++) {
            ids[i] = _issue(students[i], hashes[i], uris[i]);
        }
    }

    function _issue(
        address student,
        bytes32 diplomaHash,
        string calldata metadataURI
    ) internal returns (uint256 id) {
        // Checks
        if (student == address(0)) revert ZeroAddress();
        if (diplomaHash == bytes32(0)) revert EmptyHash();
        uint256 existing = hashToId[diplomaHash];
        if (existing != 0) revert AlreadyIssued(existing);

        // Effects
        id = ++totalDiplomas;
        _diplomas[id] = Diploma({
            diplomaHash: diplomaHash,
            issuer: msg.sender,
            student: student,
            issuedAt: uint64(block.timestamp),
            revokedAt: 0,
            reason: RevocationReason.None,
            metadataURI: metadataURI
        });
        hashToId[diplomaHash] = id;
        _studentDiplomas[student].push(id);

        // Interactions : aucune (pas d'appel externe -> pas de réentrance possible)
        emit Issued(id, msg.sender, student, diplomaHash, metadataURI);
    }

    // ---------------------------------------------------------------
    //  F2 : révocation
    // ---------------------------------------------------------------
    /**
     * @notice Révoque un diplôme. Seul l'émetteur d'origine (s'il est encore autorisé)
     *         ou l'administrateur peut le faire (ex. : clé d'une institution compromise).
     */
    function revokeDiploma(uint256 diplomaId, RevocationReason reason) external {
        Diploma storage d = _diplomas[diplomaId];
        if (d.issuedAt == 0) revert UnknownDiploma();
        if (d.revokedAt != 0) revert AlreadyRevoked();
        if (reason == RevocationReason.None) revert InvalidReason();

        bool originalIssuer = (msg.sender == d.issuer && isIssuer[msg.sender]);
        if (!originalIssuer && msg.sender != owner()) revert NotAllowedToRevoke();

        d.revokedAt = uint64(block.timestamp);
        d.reason = reason;
        emit Revoked(diplomaId, msg.sender, reason);
    }

    // ---------------------------------------------------------------
    //  F3 : vérification (lecture seule, gratuite, sans wallet)
    // ---------------------------------------------------------------
    function verify(uint256 diplomaId, bytes32 diplomaHash)
        external
        view
        returns (bool valid, Status status, address issuer, uint64 issuedAt)
    {
        Diploma storage d = _diplomas[diplomaId];
        if (d.issuedAt == 0) return (false, Status.NotFound, address(0), 0);
        if (d.diplomaHash != diplomaHash) return (false, Status.HashMismatch, d.issuer, d.issuedAt);
        if (d.revokedAt != 0) return (false, Status.Revoked, d.issuer, d.issuedAt);
        return (true, Status.Valid, d.issuer, d.issuedAt);
    }

    /// @notice Vérification à partir du seul hash (upload du PDF côté vérificateur).
    function verifyByHash(bytes32 diplomaHash)
        external
        view
        returns (bool valid, Status status, uint256 diplomaId, address issuer, uint64 issuedAt)
    {
        diplomaId = hashToId[diplomaHash];
        if (diplomaId == 0) return (false, Status.NotFound, 0, address(0), 0);
        Diploma storage d = _diplomas[diplomaId];
        if (d.revokedAt != 0) return (false, Status.Revoked, diplomaId, d.issuer, d.issuedAt);
        return (true, Status.Valid, diplomaId, d.issuer, d.issuedAt);
    }

    // ---------------------------------------------------------------
    //  Lecture
    // ---------------------------------------------------------------
    function getDiploma(uint256 diplomaId) external view returns (Diploma memory) {
        if (_diplomas[diplomaId].issuedAt == 0) revert UnknownDiploma();
        return _diplomas[diplomaId];
    }

    function getStudentDiplomas(address student) external view returns (uint256[] memory) {
        return _studentDiplomas[student];
    }
}
