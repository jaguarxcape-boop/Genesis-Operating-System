<?php
include_once("../connections/connection.php");
// get form data
	$year = $_POST['year'];
	$class = $_POST['class'];
	$studid = $_POST['studid'];
	$maths = $_POST['math'];
	$eng = $_POST['eng'];
	$social = $_POST['social'];
	$science  = $_POST['science'];
	$rme = $_POST['rme'];
	$bdt = $_POST['bdt'];
	$ict  = $_POST['ict'];
	$french  = $_POST['french'];				
	$twi = $_POST['twi'];
	$dic  = $_POST['dic'];
	$atlas = $_POST['atlas'];
	$oth1 = $_POST['oth1']; 
	$oth2 = $_POST['oth2']; 
	$oth3 = $_POST['oth3']; 
	$oth4 = $_POST['oth4']; 
	$oth5 = $_POST['oth5']; 
	$oth6 = $_POST['oth6']; 					
	$oth7 = $_POST['oth7']; 
	$oth8 = $_POST['oth8']; 
	$oth9 = $_POST['oth9']; 
	$oth10 = $_POST['oth10']; 
	
	$get_book = mysql_query("SELECT * from schoolinfo.student_book
							WHERE studid = '$studid' and year = '$year'") or die(mysql_error());
	
	if (mysql_num_rows($get_book) == 1)
	{
		$query_student = mysql_query("update schoolinfo.student_book
								set eng = '$eng', math = '$maths', soc = '$social', sci = '$science', rme = '$rme', bdt = '$bdt',
								ict = '$ict', frn = '$french', twi = '$twi', dic = '$dic', atls = '$atlas', 
								oth1 = '$oth1', oth2 = '$oth2', oth3 = '$oth3', oth4 = '$oth4', oth5 = '$oth4', 
								oth6 = '$oth6', oth7 = '$oth7', oth8 = '$oth8', oth9 = '$oth9', oth10 = '$oth10'") or die(mysql_error());
	}
	else
	{
	$query_student = mysql_query("insert into schoolinfo.student_book
								(studid, year, cid, eng, math, soc, sci, rme, bdt, ict, frn, twi, dic, atls, 
								oth1, oth2, oth3, oth4, oth5, oth6, oth7, oth8, oth9, oth10)
								values('$studid','$year', '$class','$eng','$maths','$social','$science','$rme',
								'$bdt','$ict','$french','$twi','$dic','$atlas','$oth1','$oth2','$oth3','$oth4',
								'$oth5','$oth6','$oth7','$oth8','$oth9', '$oth10')") or die(mysql_error());
	
	}
	mysql_close($schoolcon);

 //redirect to main form
 header("Location: student_book1.php")

?>