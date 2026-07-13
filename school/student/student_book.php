<?php
include_once("../connections/connection.php");

	//get variables
	$studid = $_GET['regno'];
	// get other fees variables
	$fees_variabls = mysql_query("SELECT * from schoolinfo.stud_oth_book");
	$fetch_fees = mysql_fetch_array($fees_variabls);
	
	$query_student = mysql_query("SELECT studid, regno, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, sex,
										t2.class, t2.cid, t3.clfd  from schoolinfo.student_tb as t1
										left JOIN schoolinfo.class as t2 on t2.cid = t1.class
										left join schoolinfo.classified_class as t3 on t3.cfid = t1.cfid
										WHERE studid = '$studid'") or die(mysql_error());
	$ft_student = mysql_fetch_array($query_student);
	// get student details from the database
	$query_session = mysql_query("SELECT session, year from schoolassess.current_session");
	$gt_session = mysql_fetch_assoc($query_session);
	$year = $gt_session['year'];
	$get_book = mysql_query("SELECT * from schoolinfo.student_book
							WHERE studid = '$studid' and year = '$year'") or die(mysql_error());
	$ft_books = mysql_fetch_array($get_book);
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Books</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>


</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                        		
 
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">
                                                        STORE BOOKS DISTRIBUTION TO STUDEMTS -------------- <?php  
														
															$cd =  $ft_student['class'] . ' ' . $ft_student['clfd'];
                                                        echo  ' '.$ft_student['name'] . ' ==>>  '. $cd  ;
                                                        ?>
                                                        </td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">
  
                                                        
                                                        </td> 
                                                </tr>
      <form name="frm" action="student_bookconf.php" method="post">
         
          <tr>
            <td width="22%" class="gred">Mathematics</td> 
            <td colspan="2">    <input type="text" name="math"  value="<?php echo $ft_books['math']; ?>"/>
              <input type="hidden" value="<?php  echo $studid; ?>" name="studid" />
              <input type="hidden" value="<?php  echo $ft_student['cid']; ?>" name="class" />   
              <input type="hidden" value="<?php  echo $year; ?>" name="year" />          </td>
          </tr>
          <tr>
          <td width="22%" class="gred">English Language</td> 
          <td colspan="2">    <input type="text" name="eng" value="<?php echo $ft_books['eng']; ?>"/> 	</td>
          </tr>
          <tr>
          <td width="22%" class="gred">Social Studies</td> 
          <td colspan="2">    <input type="text" name="social" value="<?php echo $ft_books['soc']; ?>"/> 	</td>
          </tr>
          <tr>
          <td width="22%" class="gred">Integrated Science</td> 
          <td colspan="2">    <input type="text" name="science" value="<?php echo $ft_books['sci']; ?>"/> 	</td>
          </tr>
          <tr>
          <td width="22%" class="gred">RME</td> 
          <td colspan="2">    <input type="text" name="rme" value="<?php echo $ft_books['rme']; ?>" /> 	</td>
          </tr>
          
            <td width="22%" class="gred">BDT</td> 
          <td colspan="2">    <input type="text" name="bdt" value="<?php echo $ft_books['bdt']; ?>"/> 	</td>
          </tr>
          <tr>
          <td width="22%" class="gred">ICT</td> 
          <td colspan="2">    <input type="text" name="ict" value="<?php echo $ft_books['bdt']; ?>"/> 	</td>
          </tr>
          <tr>
          <td width="22%" class="gred">French</td> 
          <td colspan="2">    <input type="text" name="french" value="<?php echo $ft_books['frn']; ?>"/> 	</td>
          </tr>
          <tr>
          <td width="22%" class="gred">Twi</td> 
          <td colspan="2">    <input type="text" name="twi" value="<?php echo $ft_books['twi']; ?>"/> 	</td>
          </tr>
          <tr>
          <td width="22%" class="gred">Dictionary</td> 
          <td colspan="2">    <input type="text" name="dic" value="<?php echo $ft_books['dic']; ?>"/> 	</td>
          </tr>
          
              <td width="22%" class="gred">Atlas</td> 
          <td colspan="2">    <input type="text" name="atlas" value="<?php echo $ft_books['atls']; ?>"/> 	</td>
          </tr>
   		  <?php
		  	if($fetch_fees['oth1'] !='')
			{
		  ?>
          <tr>
          <td width="22%" class="gred"><?php  echo $fetch_fees['oth1']?></td> 
          <td colspan="2">    <input type="text" name="oth1" value="<?php echo $ft_books['oth1']; ?>"/> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth1' value='0'>";
			}
			if($fetch_fees['oth2'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"><?php  echo $fetch_fees['oth2'];?></td> 
          <td colspan="2">    <input type="text" name="oth2" value="<?php echo $ft_books['oth2']; ?>"/> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth2' value='0'>";
			}

			if($fetch_fees['oth3'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth3'];?></td> 
          <td colspan="2">    <input type="text" name="oth3" value="<?php echo $ft_books['oth3']; ?>"/> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth3' value='0'>";
			}

			if($fetch_fees['oth4'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth4'];?></td> 
          <td colspan="2">    <input type="text" name="oth4" value="<?php echo $ft_books['oth4']; ?>"/> 	</td>
          </tr>
          <?php 
			}
			else
			{
				echo "<input type='hidden' name='oth4' value='0'>";
			}

			if($fetch_fees['oth5'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth5'];?></td> 
          <td colspan="2">    <input type="text" name="oth5" value="<?php echo $ft_books['oth5']; ?>"/> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth5' value='0'>";
			}

			if($fetch_fees['oth6'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth6'];?></td> 
          <td colspan="2">    <input type="text" name="oth6" value="<?php echo $ft_books['oth6']; ?>"/> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth6' value='0'>";
			}

			if($fetch_fees['oth7'] !='')
			{
		  ?>
           <tr>
          <td width="22%"  class ="gred"> <?php   echo $fetch_fees['oth7']; ?> </td> 
          <td colspan="2">    <input type="text" name="oth7" value="<?php echo $ft_books['oth7']; ?>"/> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth7' value='0'>";
			}

			if($fetch_fees['oth8'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth8'];?></td> 
          <td colspan="2">    <input type="text" name="oth8" value="<?php echo $ft_books['oth8']; ?>"/> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth8' value='0'>";
			}

		  if($fetch_fees['oth9'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth9'];?></td> 
          <td colspan="2">    <input type="text" name="oth9" value="<?php echo $ft_books['oth9']; ?>"/> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth9' value='0'>";
			}

		  if($fetch_fees['oth10'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth10'];?></td> 
          <td colspan="2">    <input type="text" name="oth10" value="<?php echo $ft_books['oth10']; ?>"/> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth10' value='0'>";
			}

		  ?>
                                    <tr id='bgg'>
                                                              <td></td> <td width="60%"><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td width="18%"></td></tr>
          </form>           
                                            
                                              </table>
                                                
                                   </td>
                                                
                                        </tr>
                      </table>
                                
                               
          </div><!--ends main content -->
                    
                    
                    <div id="footer_top"></div>
                    
        </div>
<?php
	
	mysql_close($schoolcon);
	?>				
</body>
</html>