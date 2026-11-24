package com.tthu3d.suite;

import org.junit.platform.suite.api.SelectPackages;
import org.junit.platform.suite.api.Suite;
import org.junit.platform.suite.api.SuiteDisplayName;

/**
 * Bộ test ĐƠN VỊ: logic thuần (service, exception handler, seeder) với repository được mock — không khởi động Spring,
 * không CSDL, chạy trong vài giây.   Chạy riêng:  mvn test -Dtest=UnitTestSuite
 */
@Suite
@SuiteDisplayName("Unit tests (không cần Spring/CSDL)")
@SelectPackages({"com.tthu3d.service", "com.tthu3d.exception", "com.tthu3d.config"})
public class UnitTestSuite {
}
