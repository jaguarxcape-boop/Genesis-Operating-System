<?php
include_once("../connections/connection.php");
	
	// get student details
	$qu_stud = mysql_query("SELECT regno, lname, fname, mname, t2.class, t1.academic_year,
							t1.sex, t2.class_name, t1.studid, dob, hname, t3.level
							from schoolinfo.student_tb  as t1
							left JOIN schoolinfo.class as t2 on t2.cid = t1.class
							left JOIN schoolinfo.level as t3 on t3.levelid = t1.levelid
							left JOIN schoolinfo.house_tb as t4 on t4.houseid = t1.houseid
							");
	

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>id card</title>

<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>
</head>

<body>

	<?php  
	while ($row_stud = mysql_fetch_array($qu_stud))
	{
	?>
    <table border="0" width="700px">
    <tr> <td>
<table border="0" width="348px" class="ui-corner-all">
        	<tr style="background-color:#004; color:#FFF;  font-weight:bold" class="ui-corner-all"> 
            	<td>
                <table width="100%" cellspacing="1" cellpadding="1">
                <tr> <td align="center" style="font-size:18px"> ST. FRANCIS' COMPLEX SCHOOL </td></tr>
                
                  <tr > 
            	<td style="font-size:14px" align="center"> P. O. BOX 136, JASIKAN, V/R, GHANA</td>
               
            </tr>
                </table>
                </td>
               
            </tr>
          
        <tr> 
            	<td>
                	<table width="100%" style="background-image:url(../image/logo.JPG); background-position:center; background-repeat:no-repeat">
                    	<tr> 
                        	<td colspan="2" style="color:#004"> <strong>
							<?php echo strtoupper($row_stud['lname']). ", ". strtoupper($row_stud['fname']);
			   if($row_stud['mname']== '')
			   {
			   }
			   else
			   {
				   echo ", ". strtoupper($row_stud['mname']);
			   }
			    ?>
                            </strong> </td>
                        </tr>
                        <tr> 
                        	<td> <strong>
                       	    <?php  echo $row_stud['regno']?>
                        	</strong></td>
                            <td width="37%" rowspan="3" align="right"> <img src="viewpics.php?id=<?php echo $row_stud['studid'];?>" alt="student picture" height="120" width="110" id="pics"/>  </td>
                        </tr>
                        
                        <tr> 
                        	<td> Level: <strong><?php echo $row_stud['level']; ?></strong></td>
                        </tr>
                        <tr> 
                        	<td>
                            <table width="100%" border="0" style="font-size:12px">
                        	  <tr>
                        	    <td width="35%" style="color:#004">Date of Birth:</td>
                        	    <td width="65%"><strong><?php echo $row_stud['dob']; ?></strong></td>
                      	    </tr>
                        	  <tr>
                        	    <td style="color:#004">House:</td>
                        	    <td><strong><?php echo strtoupper($row_stud['hname']); ?></strong></td>
                      	    </tr>
                        	  <tr>
                        	    <td style="color:#004">Expiry Date:</td>
                        	    <td>&nbsp;</td>
                      	    </tr>
                      	  </table></td>
                        </tr>
                        
                    </table>
                
</td>
        </tr>
            <tr style="background-color:#004; color:#FFF; font-size:16px; font-weight:bold" align="center"> 
            	<td> PUPIL IDENTITY CARD</td>
            </tr>
      </table>
        </td>
       
      

 
 <td>
 <table width="348px" border="0" style="text-align:center; font-size:12px; font-weight:bold">
   <tr>
     <td style="font-size:11px">PERIOD OF VALIDITY: AUGUST 2012 - AUUST 2015 </td>
     </tr>
     <tr>
     <td style="font-size:11px"> <img src="../image/plane.jpg" height="53" width="100" /></td>
     </tr>
     <tr>
     <td style="font-size:11px"> </td>
     </tr>
   <tr>
     <td>IF FOUND PLEASE RETURN TO:</td>
     </tr>
   <tr>
     <td>THE DIRECTOR</td>
     </tr>
   <tr style="font-size:14px">
     <td>ST. FRANCIS' COMPLEX SCHOOL</td>
     </tr>
      <tr style="font-size:14px">
     <td>P. O. BOX 136, JASIKAN</td>
     </tr>
      <tr style="font-size:14px">
     <td>V/R, GHANA</td>
     </tr>
      <tr>
     <td><img src="../image/id card.gif" height="24" width="91" /></td>
     </tr>
 </table></td>
 <td><p>|</p>
   <p>|</p>
   <p>|</p>
   <p>|</p>
   <p>|</p></td>
 </tr>
 </table>
	   <?php
	}
	   ?>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>